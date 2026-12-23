import { RoleKey } from "@prisma/client";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { assertLastSuperAdminPreserved } from "@/lib/authz";
import {
  BadRequestError,
  handleApiError,
  NotFoundError,
  privateJsonResponse,
} from "@/lib/errors";
import type { RoleKeyValue } from "@/lib/permissions";
import { revokeAllUserSessions } from "@/lib/security/session";
import { requireApiPermission } from "@/lib/session-guard";
import { isUuid } from "@/lib/utils";
import { updateUserSchema } from "@/lib/validators/admin";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid user ID.");

    const { user: actor, meta } = await requireApiPermission(request, "users", "manage", {
      entityId: id,
    });
    const body: unknown = await request.json();
    const parsed = updateUserSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          roleId: true,
          role: { select: { key: true } },
        },
      });
      if (!target) throw new NotFoundError("User not found.");

      const nextRoleKey = (parsed.roleKey ?? target.role.key) as RoleKeyValue;
      const nextIsActive = parsed.isActive ?? target.isActive;

      await assertLastSuperAdminPreserved(tx, target.id, {
        roleKey: nextRoleKey,
        isActive: nextIsActive,
        isDeleted: false,
      });

      let nextRoleId = target.roleId;
      if (parsed.roleKey && parsed.roleKey !== target.role.key) {
        const nextRole = await tx.role.findUnique({
          where: { key: parsed.roleKey as RoleKey },
          select: { id: true },
        });
        if (!nextRole) throw new BadRequestError("Role not found.");
        nextRoleId = nextRole.id;
      }

      const roleChanged = parsed.roleKey !== undefined && parsed.roleKey !== target.role.key;
      const disabledNow = parsed.isActive === false && target.isActive;
      const shouldRevoke = roleChanged || disabledNow;

      const row = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(parsed.name !== undefined ? { name: parsed.name } : {}),
          roleId: nextRoleId,
          isActive: nextIsActive,
        },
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
      });

      if (shouldRevoke) {
        await revokeAllUserSessions(tx, target.id);
      }

      await writeAuditLog(
        {
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: roleChanged
            ? "user.role_changed"
            : disabledNow
              ? "user.disabled"
              : "user.updated",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: row.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            previousRole: target.role.key,
            nextRole: row.role.key,
            previousActive: target.isActive,
            nextActive: row.isActive,
            sessionsRevoked: shouldRevoke,
          },
        },
        tx,
      );

      return row;
    });

    return privateJsonResponse({
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        isActive: updated.isActive,
        mustChangePassword: updated.mustChangePassword,
        lastLoginAt: updated.lastLoginAt?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
        roleKey: updated.role.key,
        roleName: updated.role.name,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) throw new BadRequestError("Invalid user ID.");

    const { user: actor, meta } = await requireApiPermission(request, "users", "manage", {
      entityId: id,
    });

    await prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, email: true, role: { select: { key: true } } },
      });
      if (!target) throw new NotFoundError("User not found.");

      await assertLastSuperAdminPreserved(tx, target.id, {
        roleKey: target.role.key as RoleKeyValue,
        isActive: false,
        isDeleted: true,
      });

      await tx.user.update({
        where: { id: target.id },
        data: {
          isActive: false,
          deletedAt: new Date(),
          deletedById: actor.id,
        },
      });
      await revokeAllUserSessions(tx, target.id);

      await writeAuditLog(
        {
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "user.deleted",
          outcome: "SUCCESS",
          entityType: "user",
          entityId: target.id,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { email: target.email, sessionsRevoked: true },
        },
        tx,
      );
    });

    return privateJsonResponse({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
