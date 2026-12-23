import type { Prisma, StageKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { dealScopeWhere } from "@/lib/authz";
import {
  BadRequestError,
  handleApiError,
  privateJsonResponse,
} from "@/lib/errors";
import { buildOwnerFilter, resolveOwnerIdForCreate } from "@/lib/crm-service";
import { assertAccessibleLinkedEntities } from "@/lib/phase3-helpers";
import { formatINRFromPaise, rupeesToPaise } from "@/lib/format";
import { requireApiPermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { createDealSchema } from "@/lib/validators/phase3";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "deals", "read");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);

    const q = url.searchParams.get("q")?.trim() ?? "";
    const stageParam = url.searchParams.get("stage")?.trim() ?? "";
    const ownerParam = url.searchParams.get("owner")?.trim() ?? null;
    const ownerFilter = buildOwnerFilter(user, "deals", ownerParam);

    const where: Prisma.DealWhereInput = {
      ...dealScopeWhere(user),
      ...(ownerFilter ? { ownerId: ownerFilter } : {}),
      ...(stageParam === "OPEN"
        ? { stage: { isClosed: false } }
        : ["NEW", "QUALIFIED", "PROPOSAL", "WON", "LOST"].includes(stageParam)
          ? { stage: { key: stageParam as StageKey } }
          : {}),
      ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
    };

    const [total, items] = await Promise.all([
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
          closedAt: true,
          lostReason: true,
          stage: { select: { key: true, name: true } },
          company: { select: { id: true, name: true } },
          contact: { select: { id: true, fullName: true } },
          owner: { select: { id: true, name: true } },
          createdAt: true,
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((d) => ({
        id: d.id,
        title: d.title,
        valuePaise: d.valuePaise.toString(),
        valueFormatted: formatINRFromPaise(d.valuePaise),
        expectedCloseDate: d.expectedCloseDate?.toISOString().slice(0, 10) ?? null,
        closedAt: d.closedAt?.toISOString() ?? null,
        lostReason: d.lostReason,
        stageKey: d.stage.key,
        stageName: d.stage.name,
        company: d.company,
        contact: d.contact,
        owner: d.owner,
        createdAt: d.createdAt.toISOString(),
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
    const { user, meta } = await requireApiPermission(request, "deals", "create");
    const body: unknown = await request.json();
    const parsed = createDealSchema.parse(body);

    const valuePaise = rupeesToPaise(parsed.valueRupees);
    const expectedCloseDate = parsed.expectedCloseDate
      ? new Date(`${parsed.expectedCloseDate}T00:00:00.000Z`)
      : null;

    const created = await prisma.$transaction(async (tx) => {
      const ownerId = await resolveOwnerIdForCreate(user, "deals", parsed.ownerId, tx);
      const links = await assertAccessibleLinkedEntities(
        user,
        { companyId: parsed.companyId, contactId: parsed.contactId },
        tx,
      );

      const stage = await tx.pipelineStage.findUnique({
        where: { key: parsed.stageKey as StageKey },
        select: { id: true, key: true, name: true, isClosed: true, isLost: true },
      });
      if (!stage) throw new BadRequestError("Pipeline stage not found.");

      const deal = await tx.deal.create({
        data: {
          title: parsed.title,
          valuePaise,
          currency: "INR",
          stageId: stage.id,
          expectedCloseDate,
          closedAt: stage.isClosed ? new Date() : null,
          lostReason: stage.isLost ? parsed.lostReason ?? null : null,
          companyId: links.companyId,
          contactId: links.contactId,
          ownerId,
          createdById: user.id,
        },
        select: {
          id: true,
          title: true,
          valuePaise: true,
          stage: { select: { key: true, name: true } },
          createdAt: true,
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "deal.created",
          outcome: "SUCCESS",
          entityType: "deal",
          entityId: deal.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { stageKey: deal.stage.key, valuePaise: deal.valuePaise.toString() },
        },
        tx,
      );

      return deal;
    });

    return privateJsonResponse(
      {
        deal: {
          id: created.id,
          title: created.title,
          valuePaise: created.valuePaise.toString(),
          valueFormatted: formatINRFromPaise(created.valuePaise),
          stageKey: created.stage.key,
          stageName: created.stage.name,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
