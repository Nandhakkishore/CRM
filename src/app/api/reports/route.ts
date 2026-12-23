import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dealScopeWhere, leadScopeWhere } from "@/lib/authz";
import { buildOwnerFilter } from "@/lib/crm-service";
import { getLeadSourceLabel, getLeadStatusMeta } from "@/lib/crm-constants";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import {
  formatINRFromPaise,
  istDateStringToUTCEnd,
  istDateStringToUTCStart,
} from "@/lib/format";
import { requireApiPermission } from "@/lib/session-guard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "reports", "read");
    const url = new URL(request.url);
    const dateFrom = url.searchParams.get("dateFrom")?.trim() ?? "";
    const dateTo = url.searchParams.get("dateTo")?.trim() ?? "";
    const ownerParam = url.searchParams.get("owner")?.trim() ?? null;

    // Force Sales Executive strictly to own records
    const ownerFilter = buildOwnerFilter(user, "leads", ownerParam);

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

    const [leadsByStatusRaw, leadsBySourceRaw, stages, dealsByStageRaw] =
      await Promise.all([
        prisma.lead.groupBy({
          by: ["status"],
          where: leadWhere,
          _count: { _all: true },
        }),
        prisma.lead.groupBy({
          by: ["source"],
          where: leadWhere,
          _count: { _all: true },
        }),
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
        stageKey: s.key,
        stageName: s.name,
        isWon: s.isWon,
        isLost: s.isLost,
        count: g.count,
        valuePaise: g.valuePaise.toString(),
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

    return privateJsonResponse({
      leadsByStatus: leadsByStatusRaw.map((r) => ({
        status: r.status,
        label: getLeadStatusMeta(r.status).label,
        count: r._count._all,
      })),
      leadsBySource: leadsBySourceRaw.map((r) => ({
        source: r.source,
        label: getLeadSourceLabel(r.source),
        count: r._count._all,
      })),
      dealsByStage,
      wonLost: {
        wonCount,
        wonValueFormatted: wonRow?.valueFormatted ?? "₹0",
        lostCount,
        lostValueFormatted: lostRow?.valueFormatted ?? "₹0",
        winRatePct,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
