import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission, canEditRecord, dealScopeWhere } from "@/lib/authz";
import {
  BadRequestError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import { resolveOwnerIdForUpdate } from "@/lib/crm-service";
import { assertAccessibleLinkedEntities } from "@/lib/phase3-helpers";
import { formatINRFromPaise, rupeesToPaise } from "@/lib/format";
import { requireApiPermission, requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { updateDealSchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid deal ID.");
    const { user } = await requireApiPermission(request, "deals", "read", { entityId: id });

    const deal = await prisma.deal.findFirst({
      where: { id, ...dealScopeWhere(user) },
      select: {
        id: true,
        title: true,
        valuePaise: true,
        expectedCloseDate: true,
        closedAt: true,
        lostReason: true,
        sourceLeadId: true,
        stage: { select: { key: true, name: true } },
        company: { select: { id: true, name: true } },
        contact: { select: { id: true, fullName: true } },
        ownerId: true,
        owner: { select: { id: true, name: true } },
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!deal) throw new NotFoundError("Deal not found.");

    return privateJsonResponse({
      deal: {
        ...deal,
        valuePaise: deal.valuePaise.toString(),
        valueFormatted: formatINRFromPaise(deal.valuePaise),
        expectedCloseDate: deal.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
        closedAt: deal.closedAt?.toISOString() ?? null,
        stageKey: deal.stage.key,
        stageName: deal.stage.name,
        createdAt: deal.createdAt.toISOString(),
        updatedAt: deal.updatedAt.toISOString(),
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
    if (!isUuid(id)) throw new BadRequestError("Invalid deal ID.");

    const { user, meta } = await requireApiUser(request);
    await assertPermission(user, "deals", "update", { ...meta, entityId: id });
    const body: unknown = await request.json();
    const parsed = updateDealSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.deal.findFirst({
        where: { id, ...dealScopeWhere(user) },
        include: { stage: true },
      });
      if (!existing) throw new NotFoundError("Deal not found.");

      if (!canEditRecord(user, "deals", existing.ownerId)) {
        await writeAuditLog(
          {
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: "authz.denied",
            outcome: "DENIED",
            entityType: "deal",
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

      let companyId = existing.companyId;
      let contactId = existing.contactId;
      if (parsed.companyId !== undefined) {
        if (parsed.companyId) {
          await assertAccessibleLinkedEntities(user, { companyId: parsed.companyId }, tx);
          companyId = parsed.companyId;
        } else {
          companyId = null;
        }
      }
      if (parsed.contactId !== undefined) {
        if (parsed.contactId) {
          await assertAccessibleLinkedEntities(user, { contactId: parsed.contactId }, tx);
          contactId = parsed.contactId;
        } else {
          contactId = null;
        }
      }

      const nextValuePaise =
        parsed.valueRupees !== undefined ? rupeesToPaise(parsed.valueRupees) : existing.valuePaise;

      const row = await tx.deal.update({
        where: { id: existing.id },
        data: {
          ...(parsed.title !== undefined ? { title: parsed.title } : {}),
          valuePaise: nextValuePaise,
          ...(parsed.expectedCloseDate !== undefined
            ? {
                expectedCloseDate: parsed.expectedCloseDate
                  ? new Date(`${parsed.expectedCloseDate}T00:00:00.000Z`)
                  : null,
              }
            : {}),
          ...(parsed.lostReason !== undefined ? { lostReason: parsed.lostReason || null } : {}),
          companyId,
          contactId,
          ownerId,
        },
        select: {
          id: true,
          title: true,
          valuePaise: true,
          expectedCloseDate: true,
          lostReason: true,
          stage: { select: { key: true, name: true } },
          updatedAt: true,
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "deal.updated",
          outcome: "SUCCESS",
          entityType: "deal",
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
      deal: {
        ...updated,
        valuePaise: updated.valuePaise.toString(),
        valueFormatted: formatINRFromPaise(updated.valuePaise),
        expectedCloseDate: updated.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
        stageKey: updated.stage.key,
        stageName: updated.stage.name,
        updatedAt: updated.updatedAt.toISOString(),
      },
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
    if (!isUuid(id)) throw new BadRequestError("Invalid deal ID.");

    const { user, meta } = await requireApiPermission(request, "deals", "delete", {
      entityId: id,
    });

    await prisma.$transaction(async (tx) => {
      const existing = await tx.deal.findFirst({
        where: { id, ...dealScopeWhere(user) },
        select: { id: true, title: true },
      });
      if (!existing) throw new NotFoundError("Deal not found.");

      await tx.deal.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), deletedById: user.id },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "deal.deleted",
          outcome: "SUCCESS",
          entityType: "deal",
          entityId: existing.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { title: existing.title },
        },
        tx,
      );
    });

    return privateJsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
