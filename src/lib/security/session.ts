import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { generateOpaqueToken, sha256Hex } from "@/lib/security/tokens";
import type { SessionUser } from "@/lib/authz";
import type { RoleKeyValue } from "@/lib/permissions";

const LAST_SEEN_UPDATE_INTERVAL_MS = 5 * 60 * 1000; // Update at most once every 5 minutes

export interface CreatedDbSession {
  sessionId: string;
  rawToken: string;
  expiresAt: Date;
}

export async function createDbSession(input: {
  userId: string;
  sessionVersion: number;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<CreatedDbSession> {
  const env = getEnv();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.SESSION_MAX_AGE_SECONDS * 1000);

  const session = await prisma.session.create({
    data: {
      tokenHash,
      userId: input.userId,
      sessionVersion: input.sessionVersion,
      expiresAt,
      lastSeenAt: now,
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
    },
    select: { id: true, expiresAt: true },
  });

  return {
    sessionId: session.id,
    rawToken,
    expiresAt: session.expiresAt,
  };
}

/**
 * Validates an opaque session token against PostgreSQL on every request.
 * Returns null if revoked, expired, idle-timed-out, user inactive/deleted, or sessionVersion mismatched.
 */
export async function validateDbSession(rawToken: string): Promise<SessionUser | null> {
  if (!rawToken || rawToken.length < 20) return null;

  const env = getEnv();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const idleCutoff = new Date(now.getTime() - env.SESSION_IDLE_TIMEOUT_SECONDS * 1000);

  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      sessionVersion: true,
      expiresAt: true,
      lastSeenAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          deletedAt: true,
          mustChangePassword: true,
          sessionVersion: true,
          roleId: true,
          role: { select: { key: true } },
        },
      },
    },
  });

  if (!session) return null;
  if (session.revokedAt !== null) return null;
  if (session.expiresAt <= now) return null;
  if (session.lastSeenAt < idleCutoff) return null;

  const user = session.user;
  if (!user || !user.isActive || user.deletedAt !== null) return null;
  if (user.sessionVersion !== session.sessionVersion) return null;

  // Throttle lastSeenAt writes to keep read p95 low
  if (now.getTime() - session.lastSeenAt.getTime() >= LAST_SEEN_UPDATE_INTERVAL_MS) {
    prisma.session
      .update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      })
      .catch(() => {
        // Non-fatal touch failure
      });
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role.key as RoleKeyValue,
    roleId: user.roleId,
    mustChangePassword: user.mustChangePassword,
    sessionId: session.id,
    sessionVersion: user.sessionVersion,
  };
}

export async function revokeDbSessionByToken(rawToken: string): Promise<void> {
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  await prisma.session.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeDbSessionById(sessionId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/**
 * Instantly revokes all active sessions for a user and increments sessionVersion.
 * Must be called inside the transaction that modifies password, role, or active status.
 */
export async function revokeAllUserSessions(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.user.update({
    where: { id: userId },
    data: { sessionVersion: { increment: 1 } },
  });
  await tx.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
