import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { contactScopeWhere } from "@/lib/authz";
import { ConflictError, handleApiError, privateJsonResponse } from "@/lib/errors";
import {
  assertAccessibleCompany,
  buildOwnerFilter,
  resolveOwnerIdForCreate,
} from "@/lib/crm-service";
import {
  computeFullName,
  normalizeEmail,
  normalizePhone,
} from "@/lib/normalize";
import { requireApiPermission } from "@/lib/session-guard";
import { isUuid, parsePagination } from "@/lib/utils";
import { createContactSchema } from "@/lib/validators/crm";

export const dynamic = "force-dynamic";

const ALLOWED_SORTS: Record<string, keyof Prisma.ContactOrderByWithRelationInput> = {
  createdAt: "createdAt",
  updatedAt: "updatedAt",
  fullName: "fullName",
  jobTitle: "jobTitle",
};

export async function GET(request: Request) {
  try {
    const { user } = await requireApiPermission(request, "contacts", "read");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);

    const q = url.searchParams.get("q")?.trim() ?? "";
    const ownerParam = url.searchParams.get("owner")?.trim() ?? null;
    const companyParam = url.searchParams.get("company")?.trim() ?? null;
    const sortParam = url.searchParams.get("sort")?.trim() ?? "createdAt";
    const dirParam = url.searchParams.get("dir") === "asc" ? "asc" : "desc";

    const sortField = ALLOWED_SORTS[sortParam] ?? "createdAt";
    const ownerFilter = buildOwnerFilter(user, "contacts", ownerParam);

    const where: Prisma.ContactWhereInput = {
      ...contactScopeWhere(user),
      ...(ownerFilter ? { ownerId: ownerFilter } : {}),
      ...(companyParam && isUuid(companyParam) ? { companyId: companyParam } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { emailNormalized: { contains: normalizeEmail(q) } },
              ...(normalizePhone(q).length >= 3
                ? [{ phoneNormalized: { contains: normalizePhone(q) } }]
                : []),
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.contact.count({ where }),
      prisma.contact.findMany({
        where,
        orderBy: { [sortField]: dirParam },
        skip,
        take: pageSize,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          jobTitle: true,
          companyId: true,
          company: { select: { id: true, name: true } },
          ownerId: true,
          owner: { select: { id: true, name: true } },
          createdAt: true,
        },
      }),
    ]);

    return privateJsonResponse({
      items: items.map((c) => ({
        ...c,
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
    const { user, meta } = await requireApiPermission(request, "contacts", "create");
    const body: unknown = await request.json();
    const parsed = createContactSchema.parse(body);

    const emailNormalized = parsed.email ? normalizeEmail(parsed.email) : null;
    const phoneNormalized = parsed.phone ? normalizePhone(parsed.phone) || null : null;
    const fullName = computeFullName(parsed.firstName, parsed.lastName);

    const created = await prisma.$transaction(async (tx) => {
      const ownerId = await resolveOwnerIdForCreate(user, "contacts", parsed.ownerId, tx);

      if (parsed.companyId) {
        await assertAccessibleCompany(user, parsed.companyId, tx);
      }

      // Per-owner duplicate check avoids raw DB constraint errors
      if (emailNormalized) {
        const dup = await tx.contact.findFirst({
          where: { ownerId, emailNormalized, deletedAt: null },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictError("You already have a contact with this email address.");
        }
      }
      if (phoneNormalized) {
        const dup = await tx.contact.findFirst({
          where: { ownerId, phoneNormalized, deletedAt: null },
          select: { id: true },
        });
        if (dup) {
          throw new ConflictError("You already have a contact with this phone number.");
        }
      }

      const contact = await tx.contact.create({
        data: {
          firstName: parsed.firstName,
          lastName: parsed.lastName ?? null,
          fullName,
          email: parsed.email ?? null,
          emailNormalized,
          phone: parsed.phone ?? null,
          phoneNormalized,
          jobTitle: parsed.jobTitle ?? null,
          companyId: parsed.companyId ?? null,
          ownerId,
          createdById: user.id,
        },
        select: { id: true, fullName: true, email: true, phone: true, createdAt: true },
      });

      await writeAuditLog(
        {
          actorId: user.id,
          actorEmail: user.email,
          actorRole: user.role,
          action: "contact.created",
          outcome: "SUCCESS",
          entityType: "contact",
          entityId: contact.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { ownerId },
        },
        tx,
      );

      return contact;
    });

    return privateJsonResponse(
      { contact: { ...created, createdAt: created.createdAt.toISOString() } },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
