import type { AuditOutcome, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { logger, redactSensitive } from "@/lib/logger";

export interface AuditEventInput {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  outcome: AuditOutcome;
  entityType?: string | null;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

type AuditClient = Pick<typeof prisma, "auditLog">;

/**
 * Writes an append-only audit log entry.
 * Pass a Prisma transaction client (`tx`) for mutations so the audit entry commits atomically.
 */
export async function writeAuditLog(
  input: AuditEventInput,
  client: AuditClient = prisma,
): Promise<void> {
  const safeMetadata = input.metadata
    ? (redactSensitive(input.metadata) as Prisma.InputJsonValue)
    : undefined;

  try {
    await client.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorEmail: input.actorEmail ? input.actorEmail.slice(0, 255) : null,
        actorRole: input.actorRole ? input.actorRole.slice(0, 40) : null,
        action: input.action.slice(0, 80),
        outcome: input.outcome,
        entityType: input.entityType ? input.entityType.slice(0, 50) : null,
        entityId: input.entityId ?? null,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
        ...(safeMetadata !== undefined ? { metadata: safeMetadata } : {}),
      },
    });
  } catch (err) {
    // Log internally without ever exposing secrets; if inside a transaction, rethrow so mutation rolls back
    logger.error("Failed to write audit log", { action: input.action, error: err });
    if (client !== prisma) {
      throw err;
    }
  }
}
