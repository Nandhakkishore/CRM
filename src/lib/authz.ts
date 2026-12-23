import type { Prisma } from "@prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { ConflictError, ForbiddenError } from "@/lib/errors";
import {
  canReadAll,
  canUpdateAll,
  hasGrant,
  type Action,
  type Resource,
  type RoleKeyValue,
} from "@/lib/permissions";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: RoleKeyValue;
  roleId: string;
  mustChangePassword: boolean;
  sessionId: string;
  sessionVersion: number;
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

/** Asserts that `user` holds the given permission; writes an audit denial entry on failure. */
export async function assertPermission(
  user: SessionUser,
  resource: Resource,
  action: Action,
  meta?: RequestMeta & { entityId?: string | null },
): Promise<void> {
  if (!hasGrant(user.role, resource, action)) {
    await writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "authz.denied",
      outcome: "DENIED",
      entityType: resource,
      entityId: meta?.entityId ?? null,
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
      metadata: { requiredPermission: `${resource}:${action}` },
    });
    throw new ForbiddenError();
  }
}

/**
 * Returns the Prisma `where` filter enforcing soft-delete exclusion AND record ownership.
 * Deny-by-default: any role without `read_all` is restricted to own/assigned records.
 */
export function leadScopeWhere(user: SessionUser): Prisma.LeadWhereInput {
  if (canReadAll(user.role, "leads")) return { deletedAt: null };
  return { deletedAt: null, ownerId: user.id };
}

export function companyScopeWhere(user: SessionUser): Prisma.CompanyWhereInput {
  if (canReadAll(user.role, "companies")) return { deletedAt: null };
  return { deletedAt: null, ownerId: user.id };
}

export function contactScopeWhere(user: SessionUser): Prisma.ContactWhereInput {
  if (canReadAll(user.role, "contacts")) return { deletedAt: null };
  return { deletedAt: null, ownerId: user.id };
}

export function dealScopeWhere(user: SessionUser): Prisma.DealWhereInput {
  if (canReadAll(user.role, "deals")) return { deletedAt: null };
  return { deletedAt: null, ownerId: user.id };
}

export function activityScopeWhere(user: SessionUser): Prisma.ActivityWhereInput {
  if (canReadAll(user.role, "activities")) return { deletedAt: null };
  return { deletedAt: null, ownerId: user.id };
}

export function taskScopeWhere(user: SessionUser): Prisma.TaskWhereInput {
  if (canReadAll(user.role, "tasks")) return { deletedAt: null };
  return { deletedAt: null, assigneeId: user.id };
}

export function canEditRecord(
  user: SessionUser,
  resource: Resource,
  ownerOrAssigneeId: string,
): boolean {
  if (canUpdateAll(user.role, resource)) return true;
  if (hasGrant(user.role, resource, "update_own") && ownerOrAssigneeId === user.id) {
    return true;
  }
  return false;
}

export function canViewRecord(
  user: SessionUser,
  resource: Resource,
  ownerOrAssigneeId: string,
): boolean {
  if (canReadAll(user.role, resource)) return true;
  if (hasGrant(user.role, resource, "read_own") && ownerOrAssigneeId === user.id) {
    return true;
  }
  return false;
}

/**
 * Serializes Super Admin count checks using a Postgres transaction-scoped advisory lock
 * so two concurrent requests can never remove the last active Super Admin.
 */
export async function assertLastSuperAdminPreserved(
  tx: Prisma.TransactionClient,
  targetUserId: string,
  nextState: { roleKey: RoleKeyValue; isActive: boolean; isDeleted: boolean },
): Promise<void> {
  // Advisory lock scoped to the current transaction
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(7421001)`;

  const willBeActiveSuperAdmin =
    nextState.roleKey === "SUPER_ADMIN" &&
    nextState.isActive &&
    !nextState.isDeleted;

  if (willBeActiveSuperAdmin) return;

  const remaining = await tx.user.count({
    where: {
      id: { not: targetUserId },
      isActive: true,
      deletedAt: null,
      role: { key: "SUPER_ADMIN" },
    },
  });

  if (remaining < 1) {
    throw new ConflictError(
      "Cannot complete this action: at least one active Super Admin account must remain.",
    );
  }
}
