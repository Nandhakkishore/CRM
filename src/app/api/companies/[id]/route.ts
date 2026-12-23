import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import {
  assertPermission,
  canEditRecord,
  companyScopeWhere,
} from "@/lib/authz";
import {
  BadRequestError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import { resolveOwnerIdForUpdate } from "@/lib/crm-service";
import {
  extractBusinessDomain,
  normalizeCompanyName,
  normalizePhone,
} from "@/lib/normalize";
import { requireApiPermission, requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { updateCompanySchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid company ID.");
    const { user } = await requireApiPermission(request, "companies", "read", {
      entityId: id,
    });

    const company = await prisma.company.findFirst({
      where: { id, ...companyScopeWhere(user) },
      select: {
        id: true,
        name: true,
        domain: true,
        industry: true,
        website: true,
        phone: true,
        address: true,
        city: true,
        state: true,
        postalCode: true,
        ownerId: true,
        owner: { select: { id: true, name: true } },
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!company) throw new NotFoundError("Company not found.");

    return privateJsonResponse({
      company: {
        ...company,
        createdAt: company.createdAt.toISOString(),
        updatedAt: company.updatedAt.toISOString(),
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
    if (!isUuid(id)) throw new BadRequestError("Invalid company ID.");

    const { user, meta } = await requireApiUser(request);
    await assertPermission(user, "companies", "update", { ...meta, entityId: id });
    const body: unknown = await request.json();
    const parsed = updateCompanySchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.company.findFirst({
        where: { id, ...companyScopeWhere(user) },
      });
      if (!existing) throw new NotFoundError("Company not found.");

      if (!canEditRecord(user, "companies", existing.ownerId)) {
        await writeAuditLog(
          {
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: "authz.denied",
            outcome: "DENIED",
            entityType: "company",
            entityId: id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
          tx,
        );
        throw new ForbiddenError();
      }

      const { ownerId } = await resolveOwnerIdForUpdate(
        user,
        existing.ownerId,
        parsed.ownerId,
        tx,
      );

      const nextName = parsed.name ?? existing.name;
      const nextPhone = parsed.phone !== undefined ? parsed.phone : existing.phone;
      const nextWebsite = parsed.website !== undefined ? parsed.website : existing.website;
      const nextDomain =
        parsed.domain !== undefined
          ? parsed.domain?.toLowerCase() ?? null
          : existing.domain ?? extractBusinessDomain(nextWebsite);

      const row = await tx.company.update({
        where: { id: existing.id },
        data: {
          name: nextName,
          nameNormalized: normalizeCompanyName(nextName),
          domain: nextDomain,
          ...(parsed.industry !== undefined ? { industry: parsed.industry || null } : {}),
          website: nextWebsite || null,
          phone: nextPhone || null,
          phoneNormalized: nextPhone ? normalizePhone(nextPhone) || null : null,
          ...(parsed.address !== undefined ? { address: parsed.address || null } : {}),
          ...(parsed.city !== undefined ? { city: parsed.city || null } : {}),
          ...(parsed.state !== undefined ? { state: parsed.state || null } : {}),
          ...(parsed.postalCode !== undefined ? { postalCode: parsed.postalCode || null } : {}),
          ownerId,
        },
        select: {
          id: true,
          name: true,
          domain: true,
          industry: true,
          website: true,
          phone: true,
          address: true,
          city: true,
          state: true,
          postalCode: true,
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
          action: "company.updated",
          outcome: "SUCCESS",
          entityType: "company",
          entityId: row.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { changedFields: Object.keys(parsed) },
        },
        tx,
      );

      return row;
    });

    return privateJsonResponse({
      company: { ...updated, updatedAt: updated.updatedAt.toISOString() },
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
    if (!isUuid(id)) throw new BadRequestError("Invalid company ID.");

    const { user, meta } = await requireApiPermission(request, "companies", "delete", {
      entityId: id,
    });

    await prisma.$transaction(async (tx) => {
      const existing = await tx.company.findFirst({
        where: { id, ...companyScopeWhere(user) },
        select: { id: true, name: true },
      });
      if (!existing) throw new NotFoundError("Company not found.");

      await tx.company.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), deletedById: user.id },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "company.deleted",
          outcome: "SUCCESS",
          entityType: "company",
          entityId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { name: existing.name },
        },
        tx,
      );
    });

    return privateJsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
