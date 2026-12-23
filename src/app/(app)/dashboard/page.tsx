import Link from "next/link";
import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Kanban,
  Plus,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { dealScopeWhere, leadScopeWhere, taskScopeWhere } from "@/lib/authz";
import { getTaskPriorityMeta, getTaskStatusMeta } from "@/lib/crm-constants";
import {
  formatDateIST,
  formatINRFromPaise,
  formatTimeIST,
  getISTDayBoundsUTC,
} from "@/lib/format";
import { ROLE_LABELS, canCreateRecord } from "@/lib/permissions";
import { requireUser } from "@/lib/session-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const { start: todayStart, end: todayEnd } = getISTDayBoundsUTC();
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
          deal: { select: { id: true, title: true } },
          lead: { select: { id: true, fullName: true } },
        },
      }),
    ],
    { isolationLevel: "RepeatableRead" },
  );

  const canCreate = canCreateRecord(user.role, "leads");

  const kpis = [
    {
      label: "Total Leads",
      value: totalLeads.toLocaleString("en-IN"),
      subtext: "Browse all leads",
      href: "/leads",
      icon: Users,
      iconTone: "text-[#14635c] bg-[#e6f1ef] ring-1 ring-[#cce1dc]",
      accent: "bg-[#2a7b73]",
    },
    {
      label: "Open Deals",
      value: openDealsAgg._count._all.toLocaleString("en-IN"),
      subtext: formatINRFromPaise(openDealsAgg._sum.valuePaise ?? 0n),
      href: "/deals?stage=OPEN",
      icon: Kanban,
      iconTone: "text-[#355685] bg-[#ebf0f7] ring-1 ring-[#d1dceb]",
      accent: "bg-[#4a6fa5]",
    },
    {
      label: "Won Deals",
      value: wonDealsAgg._count._all.toLocaleString("en-IN"),
      subtext: formatINRFromPaise(wonDealsAgg._sum.valuePaise ?? 0n),
      href: "/deals?stage=WON",
      icon: CheckCircle2,
      iconTone: "text-[#1f6241] bg-[#e7f3ec] ring-1 ring-[#c8e1d1]",
      accent: "bg-[#2f7d57]",
    },
    {
      label: "Lost Deals",
      value: lostDealsAgg._count._all.toLocaleString("en-IN"),
      subtext: formatINRFromPaise(lostDealsAgg._sum.valuePaise ?? 0n),
      href: "/deals?stage=LOST",
      icon: XCircle,
      iconTone: "text-[#8c3232] bg-[#f8ecec] ring-1 ring-[#e8cece]",
      accent: "bg-[#b35c5c]",
    },
    {
      label: "Pending Follow-ups",
      value: pendingFollowUps.toLocaleString("en-IN"),
      subtext: "To Do & In Progress",
      href: "/tasks?bucket=pending",
      icon: Clock,
      iconTone: "text-[#7d5517] bg-[#faf2e1] ring-1 ring-[#e9d9b8]",
      accent: "bg-[#b5853b]",
    },
    {
      label: "Overdue Follow-ups",
      value: overdueFollowUps.toLocaleString("en-IN"),
      subtext: overdueFollowUps > 0 ? "Needs attention" : "All caught up",
      href: "/tasks?bucket=overdue",
      icon: AlertTriangle,
      iconTone:
        overdueFollowUps > 0
          ? "text-[#8c3232] bg-[#f8ecec] ring-1 ring-[#e8cece]"
          : "text-[#525c5a] bg-[#efede7] ring-1 ring-[#ddd9cf]",
      accent: overdueFollowUps > 0 ? "bg-[#a64d4d]" : "bg-[#c6c2b8]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Serene Soft Sage-Linen Greeting Card (Zero Glare) */}
      <section className="rounded-2xl border border-[#d6e3de] bg-gradient-to-r from-[#e8f0ed] via-[#eff3f0] to-[#f4f1ea] p-5 sm:p-7 text-[#1e2524]">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cfded9] bg-[#fffefc]/80 px-2.5 py-1 text-[#2f423e]">
                <Calendar className="h-3.5 w-3.5 text-[#14635c]" aria-hidden="true" />
                {formatDateIST(now)}
              </span>
              <span className="rounded-full bg-[#14635c]/10 px-2.5 py-1 text-[#0f4f49]">
                {ROLE_LABELS[user.role]}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1e2524]">
              Welcome back, {user.name}
            </h1>
            <p className="text-sm text-[#4a5654]">
              Here is a calm overview of your pipeline, leads, and follow-ups due today.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canCreate ? (
              <Button asChild>
                <Link href="/leads/new">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Lead
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href="/pipeline">
                <TrendingUp className="h-4 w-4 text-[#14635c]" aria-hidden="true" />
                Open Pipeline
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Restful KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
            >
              <Card className="relative h-full overflow-hidden transition-colors group-hover:border-[#b7cdc7] group-hover:bg-[#fdfdfb]">
                <div className={`h-[3px] w-full ${kpi.accent}`} aria-hidden="true" />
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 pt-4">
                  <CardDescription className="font-semibold text-[#4e5957]">
                    {kpi.label}
                  </CardDescription>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${kpi.iconTone}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="tabular-nums text-3xl font-bold tracking-tight text-[#1e2524]">
                    {kpi.value}
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#14635c] group-hover:underline">
                    <span>{kpi.subtext}</span>
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* My Tasks Today */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 border-b border-[#ece9e1]">
          <div className="flex items-center gap-2.5">
            <CardTitle className="text-lg text-[#1e2524]">My tasks today</CardTitle>
            <Badge variant="info">{myTasksToday.length}</Badge>
          </div>
          <Link
            href="/tasks?bucket=today"
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#14635c] hover:underline shrink-0"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </CardHeader>
        <CardContent className="pt-2">
          {myTasksToday.length === 0 ? (
            <p className="py-6 text-sm text-[#525c5a]">
              No pending tasks due today. Check{" "}
              <Link href="/tasks?bucket=overdue" className="font-semibold text-[#14635c] hover:underline">
                overdue tasks
              </Link>{" "}
              or{" "}
              <Link href="/tasks?new=1" className="font-semibold text-[#14635c] hover:underline">
                schedule a follow-up
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-[#efede7]">
              {myTasksToday.map((t) => {
                const pMeta = getTaskPriorityMeta(t.priority);
                const sMeta = getTaskStatusMeta(t.status);
                return (
                  <li
                    key={t.id}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-[#f7f6f2] -mx-2 px-2 rounded-xl"
                  >
                    <div className="min-w-0">
                      <Link
                        href={
                          t.deal
                            ? `/deals/${t.deal.id}`
                            : t.lead
                              ? `/leads/${t.lead.id}`
                              : "/tasks?bucket=today"
                        }
                        className="font-semibold text-sm text-[#1e2524] hover:text-[#14635c] hover:underline truncate block"
                      >
                        {t.title}
                      </Link>
                      {t.deal || t.lead ? (
                        <p className="mt-0.5 text-xs text-[#596361] truncate">
                          {t.deal ? `Deal: ${t.deal.title}` : `Lead: ${t.lead?.fullName}`}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Badge variant={pMeta.variant}>{pMeta.label}</Badge>
                      <Badge variant={sMeta.variant}>{sMeta.label}</Badge>
                      <span className="tabular-nums rounded-md bg-[#efede7] px-2 py-0.5 text-xs font-medium text-[#3f4a48]">
                        {t.dueAt ? formatTimeIST(t.dueAt) : "—"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
