import type { Prisma, TaskPriority, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { taskScopeWhere } from "@/lib/authz";
import { createNotification } from "@/lib/crm-service";
import {
  BadRequestError,
  handleApiError,
  privateJsonResponse,
} from "@/lib/errors";
import { getISTDayBoundsUTC } from "@/lib/format";
import {
  assertAccessibleLinkedEntities,
  parseDateTimeFlexible,
  resolveTaskAssigneeForCreate,
} from "@/lib/phase3-helpers";
import { requireApiPermission } from "@/lib/session-guard";
import { isUuid, parsePagination } from "@/lib/utils";
import { createTaskSchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "tasks", "read");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);

    const statusParam = url.searchParams.get("status")?.trim() ?? "";
    const priorityParam = url.searchParams.get("priority")?.trim() ?? "";
    const assigneeParam = url.searchParams.get("assignee")?.trim() ?? "";
    const bucket = url.searchParams.get("bucket")?.trim() ?? "all";
    const { start: todayStart, end: todayEnd } = getISTDayBoundsUTC();
    const now = new Date();

    const where: Prisma.TaskWhereInput = {
      ...taskScopeWhere(user),
      ...(["TODO", "IN_PROGRESS", "DONE"].includes(statusParam)
        ? { status: statusParam as TaskStatus }
        : {}),
      ...(["LOW", "MEDIUM", "HIGH", "URGENT"].includes(priorityParam)
        ? { priority: priorityParam as TaskPriority }
        : {}),
      ...(user.role !== "SALES_EXECUTIVE" && assigneeParam && isUuid(assigneeParam)
        ? { assigneeId: assigneeParam }
        : {}),
      ...(bucket === "today"
        ? { dueAt: { gte: todayStart, lte: todayEnd }, status: { not: "DONE" } }
        : bucket === "overdue"
          ? { dueAt: { lt: now }, status: { not: "DONE" } }
          : bucket === "pending"
            ? { status: { not: "DONE" } }
            : {}),
    };

    const [total, items] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        orderBy: [{ status: "asc" }, { dueAt: "asc" }, { createdAt: "desc" }],
        skip,
        take: pageSize,
        select: {
          id: true,
          title: true,
          description: true,
          dueAt: true,
          priority: true,
          status: true,
          completedAt: true,
          assignee: { select: { id: true, name: true } },
          lead: { select: { id: true, fullName: true } },
          company: { select: { id: true, name: true } },
          contact: { select: { id: true, fullName: true } },
          deal: { select: { id: true, title: true } },
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((t) => ({
        ...t,
        dueAt: t.dueAt?.toISOString() ?? null,
        completedAt: t.completedAt?.toISOString() ?? null,
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, meta } = await requireApiPermission(request, "tasks", "create");
    const body: unknown = await request.json();
    const parsed = createTaskSchema.parse(body);

    const dueAt = parsed.dueAt ? parseDateTimeFlexible(parsed.dueAt) : null;
    if (parsed.dueAt && !dueAt) {
      throw new BadRequestError("Invalid due date/time.", {
        dueAt: ["Enter a valid due date and time."],
      });
    }

    const created = await prisma.$transaction(async (tx) => {
      const assigneeId = await resolveTaskAssigneeForCreate(user, parsed.assigneeId, tx);
      const links = await assertAccessibleLinkedEntities(
        user,
        {
          leadId: parsed.leadId,
          companyId: parsed.companyId,
          contactId: parsed.contactId,
          dealId: parsed.dealId,
        },
        tx,
      );

      const task = await tx.task.create({
        data: {
          title: parsed.title,
          description: parsed.description ?? null,
          dueAt,
          priority: parsed.priority,
          status: parsed.status,
          completedAt: parsed.status === "DONE" ? new Date() : null,
          assigneeId,
          createdById: user.id,
          ...links,
        },
        select: {
          id: true,
          title: true,
          dueAt: true,
          priority: true,
          status: true,
          assigneeId: true,
          assignee: { select: { name: true } },
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "task.created",
          outcome: "SUCCESS",
          entityType: "task",
          entityId: task.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { assigneeId, priority: task.priority },
        },
        tx,
      );

      if (assigneeId !== user.id) {
        await createNotification(
          {
            recipientId: assigneeId,
            type: "TASK_ASSIGNED",
            title: `Task assigned: ${task.title}`,
            body: `${user.name} assigned a task to you.`,
            entityType: "task",
            entityId: task.id,
          },
          tx,
        );
      }

      return task;
    });

    return privateJsonResponse(
      { task: { ...created, dueAt: created.dueAt?.toISOString() ?? null } },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
