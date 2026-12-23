import type { StageKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission, canEditRecord, dealScopeWhere } from "@/lib/authz";
import { createNotification } from "@/lib/crm-service";
import {
  BadRequestError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import { requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { moveDealStageSchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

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
    const parsed = moveDealStageSchema.parse(body);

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

      const nextStage = await tx.pipelineStage.findUnique({
        where: { key: parsed.stageKey as StageKey },
      });
      if (!nextStage) throw new BadRequestError("Invalid target stage.");

      const row = await tx.deal.update({
        where: { id: existing.id },
        data: {
          stageId: nextStage.id,
          closedAt: nextStage.isClosed ? new Date() : null,
          lostReason: nextStage.isLost ? (parsed.lostReason?.trim() ?? null) : null,
        },
        select: {
          id: true,
          title: true,
          ownerId: true,
          closedAt: true,
          lostReason: true,
          stage: { select: { key: true, name: true } },
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "deal.stage_changed",
          outcome: "SUCCESS",
          entityType: "deal",
          entityId: row.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            fromStage: existing.stage.key,
            toStage: nextStage.key,
            hasLostReason: Boolean(row.lostReason),
          },
        },
        tx,
      );

      if (existing.ownerId !== user.id) {
        await createNotification(
          {
            recipientId: existing.ownerId,
            type: "DEAL_STAGE_CHANGED",
            title: `Deal moved to ${nextStage.name}: ${row.title}`,
            body: `${user.name} moved this deal from ${existing.stage.name} to ${nextStage.name}.`,
            entityType: "deal",
            entityId: row.id,
          },
          tx,
        );
      }

      return row;
    });

    return privateJsonResponse({
      deal: {
        id: updated.id,
        stageKey: updated.stage.key,
        stageName: updated.stage.name,
        closedAt: updated.closedAt?.toISOString() ?? null,
        lostReason: updated.lostReason,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
