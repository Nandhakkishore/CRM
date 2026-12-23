import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import {
  assertPermission,
  canEditRecord,
  contactScopeWhere,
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
  assertAccessibleCompany,
  resolveOwnerIdForUpdate,
} from "@/lib/crm-service";
import {
  computeFullName,
  normalizeEmail,
  normalizePhone,
} from "@/lib/normalize";
import { requireApiPermission, requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { updateContactSchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid contact ID.");
    const { user } = await requireApiPermission(request, "contacts", "read", {
      entityId: id,
    });

    const contact = await prisma.contact.findFirst({
      where: { id, ...contactScopeWhere(user) },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        fullName: true,
        email: true,
        phone: true,
        jobTitle: true,
        companyId: true,
        company: { select: { id: true, name: true } },
        ownerId: true,
        owner: { select: { id: true, name: true } },
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!contact) throw new NotFoundError("Contact not found.");

    return privateJsonResponse({
      contact: {
        ...contact,
        createdAt: contact.createdAt.toISOString(),
        updatedAt: contact.updatedAt.toISOString(),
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
    if (!isUuid(id)) throw new BadRequestError("Invalid contact ID.");

    const { user, meta } = await requireApiUser(request);
    await assertPermission(user, "contacts", "update", { ...meta, entityId: id });
    const body: unknown = await request.json();
    const parsed = updateContactSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.contact.findFirst({
        where: { id, ...contactScopeWhere(user) },
      });
      if (!existing) throw new NotFoundError("Contact not found.");

      if (!canEditRecord(user, "contacts", existing.ownerId)) {
        await writeAuditLog(
          {
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: "authz.denied",
            outcome: "DENIED",
            entityType: "contact",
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

      let nextCompanyId = existing.companyId;
      if (parsed.companyId !== undefined) {
        if (parsed.companyId && parsed.companyId.length > 0) {
          await assertAccessibleCompany(user, parsed.companyId, tx);
          nextCompanyId = parsed.companyId;
        } else {
          nextCompanyId = null;
        }
      }

      const nextFirstName = parsed.firstName ?? existing.firstName;
      const nextLastName = parsed.lastName !== undefined ? parsed.lastName : existing.lastName;
      const nextEmail = parsed.email !== undefined ? parsed.email : existing.email;
      const nextEmailNormalized = nextEmail ? normalizeEmail(nextEmail) : null;
      const nextPhone = parsed.phone !== undefined ? parsed.phone : existing.phone;
      const nextPhoneNormalized = nextPhone ? normalizePhone(nextPhone) || null : null;

      if (nextEmailNormalized) {
        const dup = await tx.contact.findFirst({
          where: { ownerId, emailNormalized: nextEmailNormalized, deletedAt: null, id: { not: existing.id } },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictError("You already have another contact with this email address.");
        }
      }
      if (nextPhoneNormalized) {
        const dup = await tx.contact.findFirst({
          where: { ownerId, phoneNormalized: nextPhoneNormalized, deletedAt: null, id: { not: existing.id } },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictError("You already have another contact with this phone number.");
        }
      }

      const row = await tx.contact.update({
        where: { id: existing.id },
        data: {
          firstName: nextFirstName,
          lastName: nextLastName || null,
          fullName: computeFullName(nextFirstName, nextLastName),
          email: nextEmail || null,
          emailNormalized: nextEmailNormalized,
          phone: nextPhone || null,
          phoneNormalized: nextPhoneNormalized,
          ...(parsed.jobTitle !== undefined ? { jobTitle: parsed.jobTitle || null } : {}),
          companyId: nextCompanyId,
          ownerId,
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          fullName: true,
          email: true,
          phone: true,
          jobTitle: true,
          companyId: true,
          company: { select: { id: true, name: true } },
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
          action: "contact.updated",
          outcome: "SUCCESS",
          entityType: "contact",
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
      contact: { ...updated, updatedAt: updated.updatedAt.toISOString() },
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
    if (!isUuid(id)) throw new BadRequestError("Invalid contact ID.");

    const { user, meta } = await requireApiPermission(request, "contacts", "delete", {
      entityId: id,
    });

    await prisma.$transaction(async (tx) => {
      const existing = await tx.contact.findFirst({
        where: { id, ...contactScopeWhere(user) },
        select: { id: true, fullName: true },
      });
      if (!existing) throw new NotFoundError("Contact not found.");

      await tx.contact.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), deletedById: user.id },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "contact.deleted",
          outcome: "SUCCESS",
          entityType: "contact",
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
