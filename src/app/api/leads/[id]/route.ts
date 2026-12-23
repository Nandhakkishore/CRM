import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import {
  assertPermission,
  canEditRecord,
  leadScopeWhere,
} from "@/lib/authz";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import {
  createNotification,
  resolveOwnerIdForUpdate,
} from "@/lib/crm-service";
import {
  computeFullName,
  normalizeEmail,
  normalizePhone,
} from "@/lib/normalize";
import { requireApiPermission, requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { updateLeadSchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid lead ID.");
    const { user } = await requireApiPermission(request, "leads", "read", {
      entityId: id,
    });

    const lead = await prisma.lead.findFirst({
      where: { id, ...leadScopeWhere(user) },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        fullName: true,
        companyName: true,
        email: true,
        phone: true,
        source: true,
        status: true,
        notes: true,
        ownerId: true,
        owner: { select: { id: true, name: true, email: true } },
        convertedAt: true,
        convertedCompanyId: true,
        convertedContactId: true,
        convertedDealId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!lead) throw new NotFoundError("Lead not found.");

    return privateJsonResponse({
      lead: {
        ...lead,
        convertedAt: lead.convertedAt?.toISOString() ?? null,
        createdAt: lead.createdAt.toISOString(),
        updatedAt: lead.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid lead ID.");

    const { user, meta } = await requireApiUser(request);
    await assertPermission(user, "leads", "update", { ...meta, entityId: id });

    const body: unknown = await request.json();
    const parsed = updateLeadSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.lead.findFirst({
        where: { id, ...leadScopeWhere(user) },
      });
      if (!existing) throw new NotFoundError("Lead not found.");

      if (!canEditRecord(user, "leads", existing.ownerId)) {
        await writeAuditLog(
          {
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: "authz.denied",
            outcome: "DENIED",
            entityType: "lead",
            entityId: id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
          tx,
        );
        throw new ForbiddenError();
      }

      if (existing.status === "CONVERTED") {
        throw new ConflictError("Converted leads cannot be modified.");
      }

      const { ownerId, reassigned } = await resolveOwnerIdForUpdate(
        user,
        existing.ownerId,
        parsed.ownerId,
        tx,
      );

      const nextFirstName = parsed.firstName ?? existing.firstName;
      const nextLastName = parsed.lastName !== undefined ? parsed.lastName : existing.lastName;
      const nextEmail = parsed.email !== undefined ? parsed.email : existing.email;
      const nextPhone = parsed.phone !== undefined ? parsed.phone : existing.phone;

      const row = await tx.lead.update({
        where: { id: existing.id },
        data: {
          firstName: nextFirstName,
          lastName: nextLastName || null,
          fullName: computeFullName(nextFirstName, nextLastName),
          ...(parsed.companyName !== undefined
            ? { companyName: parsed.companyName || null }
            : {}),
          email: nextEmail || null,
          emailNormalized: nextEmail ? normalizeEmail(nextEmail) : null,
          phone: nextPhone || null,
          phoneNormalized: nextPhone ? normalizePhone(nextPhone) || null : null,
          ...(parsed.source !== undefined ? { source: parsed.source } : {}),
          ...(parsed.status !== undefined ? { status: parsed.status } : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes || null } : {}),
          ownerId,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          fullName: true,
          companyName: true,
          email: true,
          phone: true,
          source: true,
          status: true,
          notes: true,
          ownerId: true,
          owner: { select: { id: true, name: true } },
          updatedAt: true,
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: reassigned ? "lead.reassigned" : "lead.updated",
          outcome: "SUCCESS",
          entityType: "lead",
          entityId: row.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            changedFields: Object.keys(parsed),
            ...(reassigned ? { previousOwnerId: existing.ownerId, nextOwnerId: ownerId } : {}),
          },
        },
        tx,
      );

      if (reassigned && ownerId !== user.id) {
        await createNotification(
          {
            recipientId: ownerId,
            type: "LEAD_ASSIGNED",
            title: `Lead assigned: ${row.fullName}`,
            body: `${user.name} reassigned a lead to you.`,
            entityType: "lead",
            entityId: row.id,
          },
          tx,
        );
      }

      return row;
    });

    return privateJsonResponse({
      lead: { ...updated, updatedAt: updated.updatedAt.toISOString() },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid lead ID.");

    const { user, meta } = await requireApiPermission(request, "leads", "delete", {
      entityId: id,
    });

    await prisma.$transaction(async (tx) => {
      const existing = await tx.lead.findFirst({
        where: { id, ...leadScopeWhere(user) },
        select: { id: true, fullName: true },
      });
      if (!existing) throw new NotFoundError("Lead not found.");

      await tx.lead.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), deletedById: user.id },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "lead.deleted",
          outcome: "SUCCESS",
          entityType: "lead",
          entityId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { fullName: existing.fullName },
        },
        tx,
      );
    });

    return privateJsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
