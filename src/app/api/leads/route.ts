import type { LeadSource, LeadStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { leadScopeWhere } from "@/lib/authz";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import {
  buildOwnerFilter,
  createNotification,
  resolveOwnerIdForCreate,
} from "@/lib/crm-service";
import {
  computeFullName,
  normalizeEmail,
  normalizePhone,
} from "@/lib/normalize";
import {
  istDateStringToUTCEnd,
  istDateStringToUTCStart,
} from "@/lib/format";
import { requireApiPermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { createLeadSchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS: Record<string, keyof Prisma.LeadOrderByWithRelationInput> = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  fullName: "fullName",
  companyName: "companyName",
  status: "status",
  source: "source",
};

const VALID_STATUSES = new Set<LeadStatus>([
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "UNQUALIFIED",
  "CONVERTED",
]);

const VALID_SOURCES = new Set<LeadSource>([
  "WEBSITE",
  "REFERRAL",
  "COLD_CALL",
  "SOCIAL_MEDIA",
  "EMAIL_CAMPAIGN",
  "EVENT",
  "PARTNER",
  "OTHER",
]);

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "leads", "read");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);

    const q = url.searchParams.get("q")?.trim() ?? "";
    const statusParam = url.searchParams.get("status")?.trim() ?? "";
    const sourceParam = url.searchParams.get("source")?.trim() ?? "";
    const ownerParam = url.searchParams.get("owner")?.trim() ?? null;
    const dateFromParam = url.searchParams.get("dateFrom")?.trim() ?? "";
    const dateToParam = url.searchParams.get("dateTo")?.trim() ?? "";
    const sortParam = url.searchParams.get("sort")?.trim() ?? "createdAt";
    const dirParam = url.searchParams.get("dir") === "asc" ? "asc" : "desc";

    const sortField = ALLOWED_SORTS[sortParam] ?? "createdAt";
    const ownerFilter = buildOwnerFilter(user, "leads", ownerParam);

    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (dateFromParam) {
      const start = istDateStringToUTCStart(dateFromParam);
      if (start) createdAtFilter.gte = start;
    }
    if (dateToParam) {
      const end = istDateStringToUTCEnd(dateToParam);
      if (end) createdAtFilter.lte = end;
    }

    const where: Prisma.LeadWhereInput = {
      ...leadScopeWhere(user),
      ...(ownerFilter ? { ownerId: ownerFilter } : {}),
      ...(VALID_STATUSES.has(statusParam as LeadStatus)
        ? { status: statusParam as LeadStatus }
        : {}),
      ...(VALID_SOURCES.has(sourceParam as LeadSource)
        ? { source: sourceParam as LeadSource }
        : {}),
      ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { companyName: { contains: q, mode: "insensitive" } },
              { emailNormalized: { contains: normalizeEmail(q) } },
              ...(normalizePhone(q).length >= 3
                ? [{ phoneNormalized: { contains: normalizePhone(q) } }]
                : []),
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        orderBy: { [sortField]: dirParam },
        skip,
        take: pageSize,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          fullName: true,
          companyName: true,
          email: true,
          phone: true,
          source: true,
          status: true,
          ownerId: true,
          owner: { select: { id: true, name: true } },
          convertedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((l) => ({
        ...l,
        convertedAt: l.convertedAt?.toISOString() ?? null,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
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
    const { user, meta } = await requireApiPermission(request, "leads", "create");
    const body: unknown = await request.json();
    const parsed = createLeadSchema.parse(body);

    const emailNormalized = parsed.email ? normalizeEmail(parsed.email) : null;
    const phoneNormalized = parsed.phone ? normalizePhone(parsed.phone) || null : null;
    const fullName = computeFullName(parsed.firstName, parsed.lastName);

    const created = await prisma.$transaction(async (tx) => {
      const ownerId = await resolveOwnerIdForCreate(user, "leads", parsed.ownerId, tx);

      const lead = await tx.lead.create({
        data: {
          firstName: parsed.firstName,
          lastName: parsed.lastName ?? null,
          fullName,
          companyName: parsed.companyName ?? null,
          email: parsed.email ?? null,
          emailNormalized,
          phone: parsed.phone ?? null,
          phoneNormalized,
          source: parsed.source,
          status: parsed.status,
          notes: parsed.notes ?? null,
          ownerId,
          createdById: user.id,
        },
        select: {
          id: true,
          fullName: true,
          companyName: true,
          email: true,
          phone: true,
          source: true,
          status: true,
          ownerId: true,
          createdAt: true,
        },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "lead.created",
          outcome: "SUCCESS",
          entityType: "lead",
          entityId: lead.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { source: lead.source, status: lead.status, ownerId: lead.ownerId },
        },
        tx,
      );

      if (ownerId !== user.id) {
        await createNotification(
          {
            recipientId: ownerId,
            type: "LEAD_ASSIGNED",
            title: `New lead assigned: ${lead.fullName}`,
            body: `${user.name} assigned a lead to you.`,
            entityType: "lead",
            entityId: lead.id,
          },
          tx,
        );
      }

      return lead;
    });

    return privateJsonResponse(
      { lead: { ...created, createdAt: created.createdAt.toISOString() } },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
