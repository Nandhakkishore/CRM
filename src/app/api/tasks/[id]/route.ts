import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { assertPermission, canEditRecord, taskScopeWhere } from "@/lib/authz";
import { createNotification } from "@/lib/crm-service";
import {
  BadRequestError,
  ForbiddenError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import {
  parseDateTimeFlexible,
  resolveTaskAssigneeForUpdate,
} from "@/lib/phase3-helpers";
import { requireApiPermission, requireApiUser } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { updateTaskSchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid task ID.");

    const { user, meta } = await requireApiUser(request);
    await assertPermission(user, "tasks", "update", { ...meta, entityId: id });
    const body: unknown = await request.json();
    const parsed = updateTaskSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: { id, ...taskScopeWhere(user) },
      });
      if (!existing) throw new NotFoundError("Task not found.");

      if (!canEditRecord(user, "tasks", existing.assigneeId)) {
        await writeAuditLog(
          {
            actorId: user.id,
            actorEmail: user.email,
            actorRole: user.role,
            action: "authz.denied",
            outcome: "DENIED",
            entityType: "task",
            entityId: id,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          },
          tx,
        );
        throw new ForbiddenError();
      }

      const { assigneeId, reassigned } = await resolveTaskAssigneeForUpdate(
        user,
        existing.assigneeId,
        parsed.assigneeId,
        tx,
      );

      let dueAt = existing.dueAt;
      if (parsed.dueAt !== undefined) {
        dueAt = parsed.dueAt ? parseDateTimeFlexible(parsed.dueAt) : null;
      }

      const nextStatus = parsed.status ?? existing.status;
      const completedAt =
        nextStatus === "DONE" ? existing.completedAt ?? new Date() : null;

      const row = await tx.task.update({
        where: { id: existing.id },
        data: {
          ...(parsed.title !== undefined ? { title: parsed.title } : {}),
          ...(parsed.description !== undefined ? { description: parsed.description || null } : {}),
          dueAt,
          ...(parsed.priority !== undefined ? { priority: parsed.priority } : {}),
          status: nextStatus,
          completedAt,
          assigneeId,
        },
        select: {
          id: true,
          title: true,
          description: true,
          dueAt: true,
          priority: true,
          status: true,
          completedAt: true,
          assignee: { select: { id: true, name: true } },
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: reassigned ? "task.reassigned" : "task.updated",
          outcome: "SUCCESS",
          entityType: "task",
          entityId: row.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { status: row.status, priority: row.priority },
        },
        tx,
      );

      if (reassigned && assigneeId !== user.id) {
        await createNotification(
          {
            recipientId: assigneeId,
            type: "TASK_ASSIGNED",
            title: `Task assigned: ${row.title}`,
            body: `${user.name} reassigned a task to you.`,
            entityType: "task",
            entityId: row.id,
          },
          tx,
        );
      }

      return row;
    });

    return privateJsonResponse({
      task: {
        ...updated,
        dueAt: updated.dueAt?.toISOString() ?? null,
        completedAt: updated.completedAt?.toISOString() ?? null,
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
    if (!isUuid(id)) throw new BadRequestError("Invalid task ID.");

    const { user, meta } = await requireApiPermission(request, "tasks", "delete", {
      entityId: id,
    });

    await prisma.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: { id, ...taskScopeWhere(user) },
        select: { id: true, title: true },
      });
      if (!existing) throw new NotFoundError("Task not found.");

      await tx.task.update({
        where: { id: existing.id },
        data: { deletedAt: new Date(), deletedById: user.id },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "task.deleted",
          outcome: "SUCCESS",
          entityType: "task",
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
