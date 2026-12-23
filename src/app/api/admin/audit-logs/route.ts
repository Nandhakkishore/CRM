import type { AuditOutcome, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import { istDateStringToUTCEnd, istDateStringToUTCStart } from "@/lib/format";
import { requireApiPermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireApiPermission(request, "audit_logs", "read_all");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);

    const action = url.searchParams.get("action")?.trim() ?? "";
    const outcome = url.searchParams.get("outcome")?.trim() ?? "";
    const entityType = url.searchParams.get("entityType")?.trim() ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const dateFrom = url.searchParams.get("dateFrom")?.trim() ?? "";
    const dateTo = url.searchParams.get("dateTo")?.trim() ?? "";

    const occurredAtFilter: Prisma.DateTimeFilter = {};
    if (dateFrom) {
      const s = istDateStringToUTCStart(dateFrom);
      if (s) occurredAtFilter.gte = s;
    }
    if (dateTo) {
      const e = istDateStringToUTCEnd(dateTo);
      if (e) occurredAtFilter.lte = e;
    }

    const where: Prisma.AuditLogWhereInput = {
      ...(action ? { action: { contains: action, mode: "insensitive" } } : {}),
      ...(["SUCCESS", "DENIED", "FAILURE"].includes(outcome)
        ? { outcome: outcome as AuditOutcome }
        : {}),
      ...(entityType ? { entityType } : {}),
      ...(q
        ? {
            OR: [
              { actorEmail: { contains: q, mode: "insensitive" } },
              { action: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(Object.keys(occurredAtFilter).length > 0 ? { occurredAt: occurredAtFilter } : {}),
    };

    const [total, items] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          occurredAt: true,
          actorEmail: true,
          actorRole: true,
          action: true,
          outcome: true,
          entityType: true,
          entityId: true,
          ipAddress: true,
          metadata: true,
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((l) => ({
        ...l,
        occurredAt: l.occurredAt.toISOString(),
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
