import type { Prisma, StageKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dealScopeWhere } from "@/lib/authz";
import { buildOwnerFilter } from "@/lib/crm-service";
import { STAGE_ORDER } from "@/lib/crm-constants";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { formatINRFromPaise } from "@/lib/format";
import { requireApiPermission } from "@/lib/session-guard";

export const dynamic = "force-dynamic";

const DEFAULT_COLUMN_LIMIT = 20;

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "deals", "read");
    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const ownerParam = url.searchParams.get("owner")?.trim() ?? null;
    const stageOnly = url.searchParams.get("stage")?.trim() as StageKey | undefined;
    const offsetRaw = Number.parseInt(url.searchParams.get("offset") ?? "0", 10);
    const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0;
    const limitRaw = Number.parseInt(url.searchParams.get("limit") ?? String(DEFAULT_COLUMN_LIMIT), 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 50) : DEFAULT_COLUMN_LIMIT;

    const ownerFilter = buildOwnerFilter(user, "deals", ownerParam);
    const baseWhere: Prisma.DealWhereInput = {
      ...dealScopeWhere(user),
      ...(ownerFilter ? { ownerId: ownerFilter } : {}),
      ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
    };

    const stages = await prisma.pipelineStage.findMany({
      where: stageOnly && STAGE_ORDER.includes(stageOnly) ? { key: stageOnly } : undefined,
      orderBy: { sortOrder: "asc" },
      select: { id: true, key: true, name: true, isClosed: true, isWon: true, isLost: true },
    });

    const columns = await prisma.$transaction(
      async (tx) =>
        Promise.all(
          stages.map(async (stage) => {
            const where: Prisma.DealWhereInput = { ...baseWhere, stageId: stage.id };
            const [agg, deals] = await Promise.all([
              tx.deal.aggregate({
                where,
                _count: { _all: true },
                _sum: { valuePaise: true },
              }),
              tx.deal.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: offset,
                take: limit,
                select: {
                  id: true,
                  title: true,
                  valuePaise: true,
                  expectedCloseDate: true,
                  lostReason: true,
                  ownerId: true,
                  owner: { select: { name: true } },
                  company: { select: { id: true, name: true } },
                },
              }),
            ]);

            const totalPaise = agg._sum.valuePaise ?? 0n;
            const count = agg._count._all;

            return {
              stageKey: stage.key,
              stageName: stage.name,
              isClosed: stage.isClosed,
              isWon: stage.isWon,
              isLost: stage.isLost,
              count,
              totalPaise: totalPaise.toString(),
              totalFormatted: formatINRFromPaise(totalPaise),
              hasMore: offset + deals.length < count,
              deals: deals.map((d) => ({
                id: d.id,
                title: d.title,
                valuePaise: d.valuePaise.toString(),
                valueFormatted: formatINRFromPaise(d.valuePaise),
                expectedCloseDate: d.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
                lostReason: d.lostReason,
                ownerId: d.ownerId,
                ownerName: d.owner.name,
                companyName: d.company?.name ?? null,
              })),
            };
          }),
        ),
      { isolationLevel: "RepeatableRead" },
    );

    return privateJsonResponse({ columns });
  } catch (err) {
    return handleApiError(err);
  }
}
