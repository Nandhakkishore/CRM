import { prisma } from "@/lib/db";
import { dealScopeWhere, leadScopeWhere, taskScopeWhere } from "@/lib/authz";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { formatINRFromPaise, getISTDayBoundsUTC } from "@/lib/format";
import { requireApiUser } from "@/lib/session-guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiUser(request);
    const { start: todayStart, end: todayEnd, dateKey } = getISTDayBoundsUTC();
    const now = new Date();

    const leadWhere = leadScopeWhere(user);
    const dealWhere = dealScopeWhere(user);
    const taskWhere = taskScopeWhere(user);

    const [
      totalLeads,
      openDealsAgg,
      wonDealsAgg,
      lostDealsAgg,
      pendingFollowUps,
      overdueFollowUps,
      myTasksToday,
    ] = await prisma.$transaction(
      [
        prisma.lead.count({ where: leadWhere }),
        prisma.deal.aggregate({
          where: { ...dealWhere, stage: { isClosed: false } },
          _count: { _all: true },
          _sum: { valuePaise: true },
        }),
        prisma.deal.aggregate({
          where: { ...dealWhere, stage: { isWon: true } },
          _count: { _all: true },
          _sum: { valuePaise: true },
        }),
        prisma.deal.aggregate({
          where: { ...dealWhere, stage: { isLost: true } },
          _count: { _all: true },
          _sum: { valuePaise: true },
        }),
        prisma.task.count({
          where: { ...taskWhere, status: { not: "DONE" } },
        }),
        prisma.task.count({
          where: { ...taskWhere, status: { not: "DONE" }, dueAt: { lt: now } },
        }),
        prisma.task.findMany({
          where: {
            deletedAt: null,
            assigneeId: user.id,
            status: { not: "DONE" },
            dueAt: { gte: todayStart, lte: todayEnd },
          },
          orderBy: [{ priority: "desc" }, { dueAt: "asc" }],
          take: 10,
          select: {
            id: true,
            title: true,
            dueAt: true,
            priority: true,
            status: true,
          },
        }),
      ],
      { isolationLevel: "RepeatableRead" },
    );

    return privateJsonResponse({
      dateKeyIST: dateKey,
      metrics: {
        totalLeads,
        openDeals: openDealsAgg._count._all,
        openDealsValueFormatted: formatINRFromPaise(openDealsAgg._sum.valuePaise ?? 0n),
        wonDeals: wonDealsAgg._count._all,
        wonDealsValueFormatted: formatINRFromPaise(wonDealsAgg._sum.valuePaise ?? 0n),
        lostDeals: lostDealsAgg._count._all,
        lostDealsValueFormatted: formatINRFromPaise(lostDealsAgg._sum.valuePaise ?? 0n),
        pendingFollowUps,
        overdueFollowUps,
      },
      myTasksToday: myTasksToday.map((t) => ({
        ...t,
        dueAt: t.dueAt?.toISOString() ?? null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
