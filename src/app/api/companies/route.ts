import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { companyScopeWhere } from "@/lib/authz";
import { handleApiError, privateJsonResponse } from "@/lib/errors";
import {
  buildOwnerFilter,
  resolveOwnerIdForCreate,
} from "@/lib/crm-service";
import {
  extractBusinessDomain,
  normalizeCompanyName,
  normalizePhone,
} from "@/lib/normalize";
import { requireApiPermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { createCompanySchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS: Record<string, keyof Prisma.CompanyOrderByWithRelationInput> = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  name: "name",
  industry: "industry",
  city: "city",
};

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "companies", "read");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);

    const q = url.searchParams.get("q")?.trim() ?? "";
    const ownerParam = url.searchParams.get("owner")?.trim() ?? null;
    const sortParam = url.searchParams.get("sort")?.trim() ?? "createdAt";
    const dirParam = url.searchParams.get("dir") === "asc" ? "asc" : "desc";

    const sortField = ALLOWED_SORTS[sortParam] ?? "createdAt";
    const ownerFilter = buildOwnerFilter(user, "companies", ownerParam);

    const where: Prisma.CompanyWhereInput = {
      ...companyScopeWhere(user),
      ...(ownerFilter ? { ownerId: ownerFilter } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { domain: { contains: q, mode: "insensitive" } },
              { industry: { contains: q, mode: "insensitive" } },
              { city: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.company.count({ where }),
      prisma.company.findMany({
        where,
        orderBy: { [sortField]: dirParam },
        skip,
        take: pageSize,
        select: {
          id: true,
          name: true,
          domain: true,
          industry: true,
          city: true,
          phone: true,
          ownerId: true,
          owner: { select: { id: true, name: true } },
          createdAt: true,
          _count: {
            select: {
              contacts: { where: { deletedAt: null } },
              deals: { where: { deletedAt: null } },
            },
          },
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((c) => ({
        id: c.id,
        name: c.name,
        domain: c.domain,
        industry: c.industry,
        city: c.city,
        phone: c.phone,
        ownerId: c.ownerId,
        owner: c.owner,
        contactsCount: c._count.contacts,
        dealsCount: c._count.deals,
        createdAt: c.createdAt.toISOString(),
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
    const { user, meta } = await requireApiPermission(request, "companies", "create");
    const body: unknown = await request.json();
    const parsed = createCompanySchema.parse(body);

    const inferredDomain =
      parsed.domain?.toLowerCase() ??
      extractBusinessDomain(parsed.website) ??
      null;

    const created = await prisma.$transaction(async (tx) => {
      const ownerId = await resolveOwnerIdForCreate(user, "companies", parsed.ownerId, tx);

      const company = await tx.company.create({
        data: {
          name: parsed.name,
          nameNormalized: normalizeCompanyName(parsed.name),
          domain: inferredDomain,
          industry: parsed.industry ?? null,
          website: parsed.website ?? null,
          phone: parsed.phone ?? null,
          phoneNormalized: parsed.phone ? normalizePhone(parsed.phone) || null : null,
          address: parsed.address ?? null,
          city: parsed.city ?? null,
          state: parsed.state ?? null,
          postalCode: parsed.postalCode ?? null,
          ownerId,
          createdById: user.id,
        },
        select: { id: true, name: true, domain: true, industry: true, createdAt: true },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "company.created",
          outcome: "SUCCESS",
          entityType: "company",
          entityId: company.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { name: company.name },
        },
        tx,
      );

      return company;
    });

    return privateJsonResponse(
      { company: { ...created, createdAt: created.createdAt.toISOString() } },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
