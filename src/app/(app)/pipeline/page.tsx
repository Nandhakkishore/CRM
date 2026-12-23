import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { dealScopeWhere } from "@/lib/authz";
import { buildOwnerFilter, listActiveUsersForSelect } from "@/lib/crm-service";
import { formatINRFromPaise } from "@/lib/format";
import {
  canCreateRecord,
  canReadAll,
  canUpdateAll,
  hasGrant,
} from "@/lib/permissions";
import { requirePagePermission } from "@/lib/session-guard";
import { SimpleSearchBar } from "@/components/crm/simple-search-bar";
import { PipelineBoard, type PipelineColumnData } from "@/components/crm/pipeline-board";

export const metadata: Metadata = {
  title: "Pipeline",
};

export const dynamic = "force-dynamic";

export default async function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePagePermission("deals", "read");
  const sp = await searchParams;
  const getParam = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const q = getParam("q").trim();
  const owner = getParam("owner").trim();

  const showOwnerFilter = canReadAll(user.role, "deals");
  const ownerFilter = buildOwnerFilter(user, "deals", owner || null);

  const baseWhere: Prisma.DealWhereInput = {
    ...dealScopeWhere(user),
    ...(ownerFilter ? { ownerId: ownerFilter } : {}),
    ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
  };

  const [stages, owners] = await Promise.all([
    prisma.pipelineStage.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, key: true, name: true },
    }),
    showOwnerFilter ? listActiveUsersForSelect() : Promise.resolve([]),
  ]);

  const columns: PipelineColumnData[] = await prisma.$transaction(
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
              take: 20,
              select: {
                id: true,
                title: true,
                valuePaise: true,
                expectedCloseDate: true,
                lostReason: true,
                ownerId: true,
                owner: { select: { name: true } },
                company: { select: { name: true } },
              },
            }),
          ]);

          const totalPaise = agg._sum.valuePaise ?? 0n;
          const count = agg._count._all;

          return {
            stageKey: stage.key,
            stageName: stage.name,
            count,
            totalPaise: totalPaise.toString(),
            totalFormatted: formatINRFromPaise(totalPaise),
            hasMore: deals.length < count,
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

  return (
    <div className="space-y-5">
      <SimpleSearchBar
        basePath="/pipeline"
        placeholder="Filter deals by title…"
        initialQ={q}
        initialOwner={owner}
        owners={owners.map((o) => ({ id: o.id, name: o.name }))}
        showOwnerFilter={showOwnerFilter}
      />

      <PipelineBoard
        key={`${q}:${owner}:${columns.map((c) => `${c.stageKey}:${c.count}`).join(",")}`}
        initialColumns={columns}
        canCreate={canCreateRecord(user.role, "deals")}
        canUpdateAll={canUpdateAll(user.role, "deals")}
        canUpdateOwn={hasGrant(user.role, "deals", "update_own")}
        currentUserId={user.id}
        q={q}
        owner={owner}
      />
    </div>
  );
}
