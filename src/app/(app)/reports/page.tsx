import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dealScopeWhere, leadScopeWhere } from "@/lib/authz";
import { buildOwnerFilter, listActiveUsersForSelect } from "@/lib/crm-service";
import { getLeadSourceLabel, getLeadStatusMeta } from "@/lib/crm-constants";
import {
  formatINRFromPaise,
  istDateStringToUTCEnd,
  istDateStringToUTCStart,
} from "@/lib/format";
import { canReadAll } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { ReportsCharts } from "@/components/crm/reports-charts";
import { ReportsFilters } from "@/components/crm/reports-filters";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Reports",
};

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("reports", "read");
  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";

  const dateFrom = getParam("dateFrom").trim();
  const dateTo = getParam("dateTo").trim();
  const owner = getParam("owner").trim();

  const showOwnerFilter = canReadAll(user.role, "reports");
  const ownerFilter = buildOwnerFilter(user, "leads", owner || null);

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (dateFrom) {
    const start = istDateStringToUTCStart(dateFrom);
    if (start) createdAtFilter.gte = start;
  }
  if (dateTo) {
    const end = istDateStringToUTCEnd(dateTo);
    if (end) createdAtFilter.lte = end;
  }

  const leadWhere: Prisma.LeadWhereInput = {
    ...leadScopeWhere(user),
    ...(ownerFilter ? { ownerId: ownerFilter } : {}),
    ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
  };

  const dealWhere: Prisma.DealWhereInput = {
    ...dealScopeWhere(user),
    ...(ownerFilter ? { ownerId: ownerFilter } : {}),
    ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
  };

  const [leadsByStatusRaw, leadsBySourceRaw, stages, dealsByStageRaw, owners] =
    await Promise.all([
      prisma.lead.groupBy({ by: ["status"], where: leadWhere, _count: { _all: true } }),
      prisma.lead.groupBy({ by: ["source"], where: leadWhere, _count: { _all: true } }),
      prisma.pipelineStage.findMany({
        orderBy: { sortOrder: "asc" },
        select: { id: true, key: true, name: true, isWon: true, isLost: true },
      }),
      prisma.deal.groupBy({
        by: ["stageId"],
        where: dealWhere,
        _count: { _all: true },
        _sum: { valuePaise: true },
      }),
      showOwnerFilter ? listActiveUsersForSelect() : Promise.resolve([]),
    ]);

  const dealGroupMap = new Map(
    dealsByStageRaw.map((g) => [
      g.stageId,
      { count: g._count._all, valuePaise: g._sum.valuePaise ?? 0n },
    ]),
  );

  const dealsByStage = stages.map((s) => {
    const g = dealGroupMap.get(s.id) ?? { count: 0, valuePaise: 0n };
    return {
      stageName: s.name,
      isWon: s.isWon,
      isLost: s.isLost,
      count: g.count,
      valueRupees: Number(g.valuePaise) / 100,
      valueFormatted: formatINRFromPaise(g.valuePaise),
    };
  });

  const wonRow = dealsByStage.find((d) => d.isWon);
  const lostRow = dealsByStage.find((d) => d.isLost);
  const wonCount = wonRow?.count ?? 0;
  const lostCount = lostRow?.count ?? 0;
  const closedCount = wonCount + lostCount;
  const winRatePct = closedCount > 0 ? Math.round((wonCount / closedCount) * 100) : 0;

  const payload = {
    leadsByStatus: leadsByStatusRaw.map((r) => ({
      label: getLeadStatusMeta(r.status).label,
      count: r._count._all,
    })),
    leadsBySource: leadsBySourceRaw.map((r) => ({
      label: getLeadSourceLabel(r.source),
      count: r._count._all,
    })),
    dealsByStage: dealsByStage.map(({ stageName, count, valueRupees, valueFormatted }) => ({
      stageName,
      count,
      valueRupees,
      valueFormatted,
    })),
    wonLost: {
      wonCount,
      wonValueFormatted: wonRow?.valueFormatted ?? "₹0",
      lostCount,
      lostValueFormatted: lostRow?.valueFormatted ?? "₹0",
      winRatePct,
    },
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports</h1>
        <p className="text-sm text-slate-600">
          {showOwnerFilter
            ? "Organization-wide performance across leads and deals."
            : "Your personal sales performance across your assigned records."}
        </p>
      </div>

      <ReportsFilters
        initialDateFrom={dateFrom}
        initialDateTo={dateTo}
        initialOwner={owner}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
        showOwnerFilter={showOwnerFilter}
      />

      {/* Won / Lost Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Won Deals</CardDescription>
            <CardTitle className="text-2xl text-green-800">{wonCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm font-medium text-slate-700">
            {payload.wonLost.wonValueFormatted}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Lost Deals</CardDescription>
            <CardTitle className="text-2xl text-red-800">{lostCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm font-medium text-slate-700">
            {payload.wonLost.lostValueFormatted}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Win Rate</CardDescription>
            <CardTitle className="text-2xl text-slate-900">{winRatePct}%</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-600">
            Based on {closedCount} closed deals
          </CardContent>
        </Card>
      </div>

      {/* Lazy-Loaded Charts */}
      <ReportsCharts data={payload} />

      {/* Accessible Tabular Breakdown */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Deals by Stage</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Deals by stage table">
            <table className="w-full min-w-[360px] text-left text-sm">
              <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Deals</th>
                  <th className="px-4 py-3">Total Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {payload.dealsByStage.map((d) => (
                  <tr key={d.stageName}>
                    <td className="px-4 py-3 font-medium text-slate-900">{d.stageName}</td>
                    <td className="px-4 py-3 text-slate-700">{d.count}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{d.valueFormatted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
