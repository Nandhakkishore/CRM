import Link from "next/link";
import type { Metadata } from "next";
import type { Prisma, StageKey } from "@prisma/client";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { dealScopeWhere } from "@/lib/authz";
import { STAGE_BADGE_VARIANTS } from "@/lib/crm-constants";
import { formatDateIST, formatINRFromPaise } from "@/lib/format";
import { canCreateRecord } from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { Pagination } from "@/components/crm/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Deals",
};

export const dynamic = "force-dynamic";

export default async function DealsListPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("deals", "read");
  const sp = await searchParams;
  const stage = (Array.isArray(sp.stage) ? sp.stage[0] : sp.stage)?.trim() ?? "";
  const { page, pageSize, skip } = parsePagination(sp.page, 25);

  const where: Prisma.DealWhereInput = {
    ...dealScopeWhere(user),
    ...(stage === "OPEN"
      ? { stage: { isClosed: false } }
      : ["NEW", "QUALIFIED", "PROPOSAL", "WON", "LOST"].includes(stage)
        ? { stage: { key: stage as StageKey } }
        : {}),
  };

  const [total, deals] = await Promise.all([
    prisma.deal.count({ where }),
    prisma.deal.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
      select: {
        id: true,
        title: true,
        valuePaise: true,
        expectedCloseDate: true,
        stage: { select: { key: true, name: true } },
        company: { select: { name: true } },
        owner: { select: { name: true } },
      },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const heading =
    stage === "OPEN"
      ? "Open Deals"
      : stage === "WON"
        ? "Won Deals"
        : stage === "LOST"
          ? "Lost Deals"
          : "All Deals";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{heading}</h1>
          <p className="text-sm text-slate-600">{total.toLocaleString("en-IN")} deals</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/pipeline">Kanban View</Link>
          </Button>
          {canCreateRecord(user.role, "deals") ? (
            <Button asChild>
              <Link href="/deals/new">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Deal
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: "", label: "All" },
          { key: "OPEN", label: "Open" },
          { key: "WON", label: "Won" },
          { key: "LOST", label: "Lost" },
        ].map((f) => (
          <Button key={f.key || "all"} size="sm" variant={stage === f.key ? "default" : "outline"} asChild>
            <Link href={f.key ? `/deals?stage=${f.key}` : "/deals"}>{f.label}</Link>
          </Button>
        ))}
      </div>

      {deals.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-slate-600">
            No deals found for this filter.
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Deals table">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Deal</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Close Date</th>
                    <th className="px-4 py-3">Owner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {deals.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <Link href={`/deals/${d.id}`} className="font-medium text-[#14635c] hover:underline">
                          {d.title}
                        </Link>
                        {d.company ? <p className="text-xs text-slate-500">{d.company.name}</p> : null}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={STAGE_BADGE_VARIANTS[d.stage.key]}>{d.stage.name}</Badge>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {formatINRFromPaise(d.valuePaise)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {d.expectedCloseDate
                          ? formatDateIST(`${d.expectedCloseDate.toISOString().slice(0, 10)}T00:00:00Z`)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{d.owner.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              basePath="/deals"
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={pageSize}
              searchParams={{ stage: stage || undefined }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
