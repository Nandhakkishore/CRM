import { RoleKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { ConflictError, handleApiError, privateJsonResponse } from "@/lib/errors";
import { normalizeEmail } from "@/lib/normalize";
import { hashPassword } from "@/lib/security/password";
import { requireApiPermission } from "@/lib/session-guard";
import { parsePagination } from "@/lib/utils";
import { createUserSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireApiPermission(request, "users", "manage");
    const url = new URL(request.url);
    const { page, pageSize, skip } = parsePagination(url.searchParams.get("page"), 25);
    const q = url.searchParams.get("q")?.trim() ?? "";

    const where = {
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { emailNormalized: { contains: normalizeEmail(q) } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
          role: { select: { key: true, name: true } },
        },
      }),
    ]);

    return privateJsonResponse({
      items: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        isActive: u.isActive,
        mustChangePassword: u.mustChangePassword,
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        createdAt: u.createdAt.toISOString(),
        roleKey: u.role.key,
        roleName: u.role.name,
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
    const { user: actor, meta } = await requireApiPermission(request, "users", "manage");
    const body: unknown = await request.json();
    const parsed = createUserSchema.parse(body);

    const emailNormalized = normalizeEmail(parsed.email);
    const existing = await prisma.user.findFirst({
      where: { emailNormalized, deletedAt: null },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictError("An active user with this email already exists.");
    }

    const role = await prisma.role.findUnique({
      where: { key: parsed.roleKey as RoleKey },
      select: { id: true, key: true, name: true },
    });
    if (!role) {
      throw new ConflictError("Selected role is unavailable.");
    }

    const passwordHash = await hashPassword(parsed.temporaryPassword);

    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.user.create({
        data: {
          name: parsed.name,
          email: emailNormalized,
          emailNormalized,
          passwordHash,
          roleId: role.id,
          isActive: true,
          mustChangePassword: true,
        },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          mustChangePassword: true,
          createdAt: true,
          role: { select: { key: true, name: true } },
        },
      });

      await writeAuditLog(
        {
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "user.created",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: row.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { email: row.email, roleKey: row.role.key },
        },
        tx,
      );

      return row;
    });

    return privateJsonResponse(
      {
        user: {
          id: created.id,
          name: created.name,
          email: created.email,
          isActive: created.isActive,
          mustChangePassword: created.mustChangePassword,
          createdAt: created.createdAt.toISOString(),
          roleKey: created.role.key,
          roleName: created.role.name,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
