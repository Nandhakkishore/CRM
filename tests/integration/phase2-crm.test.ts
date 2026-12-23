import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/authz";
import { checkDuplicatesNonLeaking } from "@/lib/crm-service";
import { normalizeCompanyName, normalizeEmail, normalizePhone } from "@/lib/normalize";

describe("Phase 2 CRM DB & privacy invariants", () => {
  const tag = `p2-${Date.now()}`;
  const createdLeadIds: string[] = [];
  const createdCompanyIds: string[] = [];
  const createdContactIds: string[] = [];
  const createdDealIds: string[] = [];

  afterAll(async () => {
    await prisma.deal.deleteMany({ where: { id: { in: createdDealIds } } });
    await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    await prisma.contact.deleteMany({ where: { id: { in: createdContactIds } } });
    await prisma.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
    await prisma.$disconnect();
  });

  it("warns about duplicate email/phone WITHOUT leaking hidden records to another Sales Exec", async () => {
    const exec1 = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "exec1@crm.local", deletedAt: null },
      include: { role: true },
    });
    const exec2 = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "exec2@crm.local", deletedAt: null },
      include: { role: true },
    });

    const hiddenEmail = `hidden-${tag}@secretcorp.in`;
    const hiddenPhone = "9812345678";
    const ownEmail = `own-${tag}@mycorp.in`;

    const hiddenLead = await prisma.lead.create({
      data: {
        firstName: "TopSecret",
        lastName: "Prospect",
        fullName: "TopSecret Prospect",
        companyName: "Secret Corp",
        email: hiddenEmail,
        emailNormalized: normalizeEmail(hiddenEmail),
        phone: `+91 ${hiddenPhone}`,
        phoneNormalized: normalizePhone(`+91 ${hiddenPhone}`),
        ownerId: exec2.id,
        createdById: exec2.id,
      },
    });
    createdLeadIds.push(hiddenLead.id);

    const ownLead = await prisma.lead.create({
      data: {
        firstName: "Own",
        lastName: "Prospect",
        fullName: "Own Prospect",
        email: ownEmail,
        emailNormalized: normalizeEmail(ownEmail),
        ownerId: exec1.id,
        createdById: exec1.id,
      },
    });
    createdLeadIds.push(ownLead.id);

    const exec1Actor: SessionUser = {
      id: exec1.id,
      name: exec1.name,
      email: exec1.email,
      role: "SALES_EXECUTIVE",
      roleId: exec1.roleId,
      mustChangePassword: false,
      sessionId: "test-sid",
      sessionVersion: exec1.sessionVersion,
    };

    const hiddenResult = await checkDuplicatesNonLeaking(exec1Actor, {
      emailNormalized: normalizeEmail(hiddenEmail),
      phoneNormalized: normalizePhone(hiddenPhone),
    });

    expect(hiddenResult.accessibleMatches).toEqual([]);
    expect(hiddenResult.hasHiddenEmailDuplicate).toBe(true);
    expect(hiddenResult.hasHiddenPhoneDuplicate).toBe(true);
    const serialized = JSON.stringify(hiddenResult);
    expect(serialized).not.toContain("TopSecret");
    expect(serialized).not.toContain("Secret Corp");
    expect(serialized).not.toContain(hiddenLead.id);
    expect(serialized).not.toContain(exec2.id);

    const ownResult = await checkDuplicatesNonLeaking(exec1Actor, {
      emailNormalized: normalizeEmail(ownEmail),
    });
    expect(ownResult.accessibleMatches.length).toBe(1);
    expect(ownResult.accessibleMatches[0]?.id).toBe(ownLead.id);
    expect(ownResult.hasHiddenEmailDuplicate).toBe(false);
  });

  it("allows per-owner contact emails without blocking another Sales Exec", async () => {
    const exec1 = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "exec1@crm.local", deletedAt: null },
    });
    const exec2 = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "exec2@crm.local", deletedAt: null },
    });

    const sharedEmail = `shared-${tag}@customer.in`;
    const c1 = await prisma.contact.create({
      data: {
        firstName: "Same",
        lastName: "Person",
        fullName: "Same Person",
        email: sharedEmail,
        emailNormalized: sharedEmail,
        ownerId: exec1.id,
        createdById: exec1.id,
      },
    });
    const c2 = await prisma.contact.create({
      data: {
        firstName: "Same",
        lastName: "Person",
        fullName: "Same Person",
        email: sharedEmail,
        emailNormalized: sharedEmail,
        ownerId: exec2.id,
        createdById: exec2.id,
      },
    });
    createdContactIds.push(c1.id, c2.id);

    // Same owner duplicate IS rejected by partial unique index
    await expect(
      prisma.contact.create({
        data: {
          firstName: "Dup",
          fullName: "Dup",
          email: sharedEmail,
          emailNormalized: sharedEmail,
          ownerId: exec1.id,
          createdById: exec1.id,
        },
      }),
    ).rejects.toThrow(/Unique constraint|contacts_owner_email_active_uidx/i);
  });

  it("prevents double-converting a lead via unique sourceLeadId constraint", async () => {
    const exec1 = await prisma.user.findFirstOrThrow({
      where: { emailNormalized: "exec1@crm.local", deletedAt: null },
    });
    const newStage = await prisma.pipelineStage.findFirstOrThrow({ where: { key: "NEW" } });
    const company = await prisma.company.create({
      data: {
        name: `Conv Co ${tag}`,
        nameNormalized: normalizeCompanyName(`Conv Co ${tag}`),
        ownerId: exec1.id,
        createdById: exec1.id,
      },
    });
    createdCompanyIds.push(company.id);

    const lead = await prisma.lead.create({
      data: {
        firstName: "Conv",
        fullName: "Conv Lead",
        ownerId: exec1.id,
        createdById: exec1.id,
      },
    });
    createdLeadIds.push(lead.id);

    const d1 = await prisma.deal.create({
      data: {
        title: "First deal",
        valuePaise: 500000n,
        stageId: newStage.id,
        companyId: company.id,
        sourceLeadId: lead.id,
        ownerId: exec1.id,
        createdById: exec1.id,
      },
    });
    createdDealIds.push(d1.id);

    await expect(
      prisma.deal.create({
        data: {
          title: "Duplicate conversion deal",
          valuePaise: 500000n,
          stageId: newStage.id,
          companyId: company.id,
          sourceLeadId: lead.id,
          ownerId: exec1.id,
          createdById: exec1.id,
        },
      }),
    ).rejects.toThrow(/Unique constraint|source_lead_id/i);
  });
});
