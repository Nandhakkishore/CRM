import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

import { prisma } from "@/lib/db";
import { assertLastSuperAdminPreserved } from "@/lib/authz";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/security/rate-limit";
import {
  createDbSession,
  revokeAllUserSessions,
  validateDbSession,
} from "@/lib/security/session";

describe("Phase 1 PostgreSQL security invariants", () => {
  const testIp = "198.51.100.77";
  const testEmail = `ratelimit-test-${Date.now()}@crm.local`;

  beforeAll(async () => {
    await clearLoginFailures(testEmail, testIp);
  });

  afterAll(async () => {
    await clearLoginFailures(testEmail, testIp);
    await prisma.$disconnect();
  });

  it("enforces append-only immutability on audit_logs at the DB trigger level", async () => {
    const entry = await prisma.auditLog.create({
      data: {
        action: "test.immutable_check",
        outcome: "SUCCESS",
        entityType: "test",
      },
    });

    await expect(
      prisma.$executeRaw`UPDATE "audit_logs" SET "action" = 'tampered' WHERE "id" = ${entry.id}::uuid`,
    ).rejects.toThrow(/append-only/i);

    await expect(
      prisma.$executeRaw`DELETE FROM "audit_logs" WHERE "id" = ${entry.id}::uuid`,
    ).rejects.toThrow(/append-only/i);
  });

  it("rate-limits login after 5 failures per email+IP and clears on success", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await checkLoginRateLimit(testEmail, testIp)).allowed).toBe(true);
      await recordLoginFailure(testEmail, testIp);
    }
    const blocked = await checkLoginRateLimit(testEmail, testIp);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    await clearLoginFailures(testEmail, testIp);
    expect((await checkLoginRateLimit(testEmail, testIp)).allowed).toBe(true);
  });

  it("immediately revokes DB sessions when sessionVersion increments", async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "admin@crm.local", deletedAt: null },
    });

    const created = await createDbSession({
      userId: admin.id,
      sessionVersion: admin.sessionVersion,
      ipAddress: "127.0.0.1",
      userAgent: "vitest",
    });

    const validBefore = await validateDbSession(created.rawToken);
    expect(validBefore?.id).toBe(admin.id);

    await prisma.$transaction(async (tx) => {
      await revokeAllUserSessions(tx, admin.id);
    });

    const validAfter = await validateDbSession(created.rawToken);
    expect(validAfter).toBeNull();
  });

  it("blocks removing the last active Super Admin", async () => {
    const admins = await prisma.user.findMany({
      where: { isActive: true, deletedAt: null, role: { key: "SUPER_ADMIN" } },
      select: { id: true },
    });
    expect(admins.length).toBe(1);
    const onlyAdmin = admins[0]!;

    await expect(
      prisma.$transaction(async (tx) => {
        await assertLastSuperAdminPreserved(tx, onlyAdmin.id, {
          roleKey: "VIEWER",
          isActive: true,
          isDeleted: false,
        });
      }),
    ).rejects.toThrow(/at least one active Super Admin/i);
  });

  it("rejects negative deal values and unlinked activities via CHECK constraints", async () => {
    const admin = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "admin@crm.local", deletedAt: null },
    });
    const stage = await prisma.pipelineStage.findFirstOrThrow({
      where: { key: "NEW" },
    });

    await expect(
      prisma.deal.create({
        data: {
          title: "Negative Deal",
          valuePaise: -100n,
          stageId: stage.id,
          ownerId: admin.id,
          createdById: admin.id,
        },
      }),
    ).rejects.toThrow(/deals_value_paise_non_negative|check constraint/i);

    await expect(
      prisma.activity.create({
        data: {
          type: "NOTE",
          subject: "Orphan Note",
          occurredAt: new Date(),
          ownerId: admin.id,
          createdById: admin.id,
        },
      }),
    ).rejects.toThrow(/activities_must_link_entity|check constraint/i);
  });
});
