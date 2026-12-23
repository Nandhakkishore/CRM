import type { Metadata } from "next";
import type { Prisma, TaskStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { taskScopeWhere } from "@/lib/authz";
import { listActiveUsersForSelect } from "@/lib/crm-service";
import { getISTDayBoundsUTC } from "@/lib/format";
import { canAssignOthers, canCreateRecord, canDelete } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { TasksClient } from "@/components/crm/tasks-client";
import { Pagination } from "@/components/crm/pagination";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Tasks",
};

export const dynamic = "force-dynamic";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("tasks", "read");
  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";

  const bucket = getParam("bucket").trim() || "all";
  const status = getParam("status").trim();
  const autoOpenNew = getParam("new") === "1";
  const { page, pageSize, skip } = parsePagination(sp.page, 25);

  const { start: todayStart, end: todayEnd } = getISTDayBoundsUTC();
  const now = new Date();

  const where: Prisma.TaskWhereInput = {
    ...taskScopeWhere(user),
    ...(["TODO", "IN_PROGRESS", "DONE"].includes(status)
      ? { status: status as TaskStatus }
      : {}),
    ...(bucket === "today"
      ? { dueAt: { gte: todayStart, lte: todayEnd }, status: { not: "DONE" } }
      : bucket === "overdue"
        ? { dueAt: { lt: now }, status: { not: "DONE" } }
        : bucket === "pending"
          ? { status: { not: "DONE" } }
          : {}),
  };

  const assignOthers = canAssignOthers(user.role, "tasks");
  const [total, tasks, assignees] = await Promise.all([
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
        assigneeId: true,
        assignee: { select: { name: true } },
        lead: { select: { id: true, fullName: true } },
        company: { select: { id: true, name: true } },
        contact: { select: { id: true, fullName: true } },
        deal: { select: { id: true, title: true } },
      },
    }),
    assignOthers ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      <TasksClient
        key={`${bucket}:${status}:${page}`}
        initialTasks={tasks.map((t) => {
          let linkLabel: string | null = null;
          let linkHref: string | null = null;
          if (t.deal) {
            linkLabel = `Deal: ${t.deal.title}`;
            linkHref = `/deals/${t.deal.id}`;
          } else if (t.lead) {
            linkLabel = `Lead: ${t.lead.fullName}`;
            linkHref = `/leads/${t.lead.id}`;
          } else if (t.company) {
            linkLabel = `Company: ${t.company.name}`;
            linkHref = `/companies/${t.company.id}`;
          } else if (t.contact) {
            linkLabel = `Contact: ${t.contact.fullName}`;
            linkHref = `/contacts/${t.contact.id}`;
          }
          return {
            id: t.id,
            title: t.title,
            description: t.description,
            dueAt: t.dueAt?.toISOString() ?? null,
            priority: t.priority,
            status: t.status,
            assigneeId: t.assigneeId,
            assigneeName: t.assignee.name,
            linkLabel,
            linkHref,
          };
        })}
        initialBucket={bucket}
        initialStatus={status}
        canCreate={canCreateRecord(user.role, "tasks")}
        canDelete={canDelete(user.role, "tasks")}
        canAssignOthers={assignOthers}
        assignees={assignees.map((a) => ({ id: a.id, name: a.name }))}
        currentUserId={user.id}
        autoOpenNew={autoOpenNew}
      />
      {total > pageSize ? (
        <Card>
          <Pagination
            basePath="/tasks"
            page={page}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            searchParams={{ bucket, status }}
          />
        </Card>
      ) : null}
    </div>
  );
}
