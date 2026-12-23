import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  ActivityType,
  LeadSource,
  LeadStatus,
  PrismaClient,
  StageKey,
  TaskPriority,
  TaskStatus,
} from "@prisma/client";
import { computeFullName, normalizeCompanyName, normalizeEmail } from "../src/lib/normalize";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run performance seed in production.");
  process.exit(1);
}

const prisma = new PrismaClient();

const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Sai", "Rohan",
  "Ananya", "Diya", "Isha", "Kavya", "Meera", "Neha", "Priya", "Riya",
  "Suresh", "Kiran", "Manoj", "Deepak", "Pooja", "Sneha", "Vikram", "Nikhil",
];
const LAST_NAMES = [
  "Sharma", "Verma", "Nair", "Menon", "Iyer", "Rao", "Patel", "Reddy",
  "Desai", "Gupta", "Mehta", "Joshi", "Kulkarni", "Bhat", "Pillai", "Singh",
];
const COMPANY_PREFIX = [
  "Bharat", "Indus", "Deccan", "Vayu", "Kaveri", "Apex", "Nexus", "Horizon",
  "Vertex", "Summit", "Orion", "Prime", "Nova", "Core", "Zenith", "Pulse",
];
const COMPANY_SUFFIX = [
  "Systems", "Tech", "Labs", "Solutions", "Logistics", "Motors", "Energy", "Infotech",
];
const CITIES = ["Bengaluru", "Mumbai", "Pune", "Hyderabad", "Chennai", "Delhi", "Kochi"];
const INDUSTRIES = ["SaaS", "Manufacturing", "Fintech", "Healthcare", "Retail", "Logistics"];
const LEAD_STATUSES: LeadStatus[] = [
  "NEW", "NEW", "CONTACTED", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED",
];
const LEAD_SOURCES: LeadSource[] = [
  "WEBSITE", "REFERRAL", "COLD_CALL", "SOCIAL_MEDIA", "EMAIL_CAMPAIGN", "EVENT", "PARTNER", "OTHER",
];
const STAGE_KEYS: StageKey[] = ["NEW", "NEW", "QUALIFIED", "QUALIFIED", "PROPOSAL", "WON", "LOST"];
const ACTIVITY_TYPES: ActivityType[] = ["CALL", "MEETING", "NOTE"];
const TASK_PRIORITIES: TaskPriority[] = ["LOW", "MEDIUM", "MEDIUM", "HIGH", "URGENT"];
const TASK_STATUSES: TaskStatus[] = ["TODO", "TODO", "IN_PROGRESS", "DONE"];

function pick<T>(arr: readonly T[], idx: number): T {
  return arr[idx % arr.length]!;
}

async function main() {
  const existingLeads = await prisma.lead.count({ where: { deletedAt: null } });
  if (existingLeads >= 10_000) {
    console.log(`Already have ${existingLeads} leads; skipping perf seed.`);
    return;
  }

  const startMs = Date.now();
  const owners = await prisma.user.findMany({
    where: {
      deletedAt: null,
      isActive: true,
      role: { key: { in: ["SALES_EXECUTIVE", "SALES_MANAGER"] } },
    },
    select: { id: true, email: true },
  });
  if (owners.length === 0) throw new Error("Run npm run db:seed first.");

  const stages = await prisma.pipelineStage.findMany();
  const stageMap = new Map(stages.map((s) => [s.key, s.id]));
  const now = Date.now();

  // 1. 500 Companies
  console.log("Seeding 500 companies…");
  const companyIds: string[] = [];
  const companiesData = Array.from({ length: 500 }, (_, i) => {
    const id = crypto.randomUUID();
    companyIds.push(id);
    const name = `${pick(COMPANY_PREFIX, i)} ${pick(COMPANY_SUFFIX, Math.floor(i / 4))} ${i + 1}`;
    const owner = pick(owners, i);
    return {
      id,
      name,
      nameNormalized: normalizeCompanyName(name),
      domain: `perfco-${i + 1}.example.in`,
      industry: pick(INDUSTRIES, i),
      city: pick(CITIES, i),
      ownerId: owner.id,
      createdById: owner.id,
      createdAt: new Date(now - (i % 180) * 86_400_000),
    };
  });
  await prisma.company.createMany({ data: companiesData });

  // 2. 1,000 Contacts
  console.log("Seeding 1,000 contacts…");
  const contactIds: string[] = [];
  const contactsData = Array.from({ length: 1_000 }, (_, i) => {
    const id = crypto.randomUUID();
    contactIds.push(id);
    const firstName = pick(FIRST_NAMES, i);
    const lastName = pick(LAST_NAMES, i * 3);
    const owner = pick(owners, i);
    const email = `perf.contact.${i + 1}@example.in`;
    return {
      id,
      firstName,
      lastName,
      fullName: computeFullName(firstName, lastName),
      email,
      emailNormalized: normalizeEmail(email),
      phone: `90000${String(i).padStart(5, "0")}`,
      phoneNormalized: `90000${String(i).padStart(5, "0")}`,
      companyId: pick(companyIds, i),
      ownerId: owner.id,
      createdById: owner.id,
      createdAt: new Date(now - (i % 180) * 86_400_000),
    };
  });
  await prisma.contact.createMany({ data: contactsData });

  // 3. 10,000 Leads (batched 2,000 per insert)
  console.log("Seeding 10,000 leads…");
  const leadIds: string[] = [];
  const leadOwnerMap = new Map<string, string>();
  for (let offset = 0; offset < 10_000; offset += 2_000) {
    const batch = Array.from({ length: 2_000 }, (_, j) => {
      const i = offset + j;
      const id = crypto.randomUUID();
      const owner = pick(owners, i);
      leadIds.push(id);
      leadOwnerMap.set(id, owner.id);
      const firstName = pick(FIRST_NAMES, i);
      const lastName = pick(LAST_NAMES, i * 7);
      const status = pick(LEAD_STATUSES, i);
      const email = `perf.lead.${i + 1}@prospect.example.in`;
      const phone = `91${String(10000000 + i).slice(-8)}`;
      const createdAt = new Date(now - (i % 180) * 86_400_000 - (i % 24) * 3_600_000);
      return {
        id,
        firstName,
        lastName,
        fullName: computeFullName(firstName, lastName),
        companyName: `${pick(COMPANY_PREFIX, i)} ${pick(COMPANY_SUFFIX, i * 3)}`,
        email,
        emailNormalized: email,
        phone,
        phoneNormalized: phone,
        source: pick(LEAD_SOURCES, i),
        status,
        ownerId: owner.id,
        createdById: owner.id,
        createdAt,
      };
    });
    await prisma.lead.createMany({ data: batch });
  }

  // 4. 2,000 Deals
  console.log("Seeding 2,000 deals…");
  const dealIds: string[] = [];
  const dealOwnerMap = new Map<string, string>();
  const dealsData = Array.from({ length: 2_000 }, (_, i) => {
    const id = crypto.randomUUID();
    const owner = pick(owners, i);
    const stageKey = pick(STAGE_KEYS, i);
    const stageId = stageMap.get(stageKey)!;
    dealIds.push(id);
    dealOwnerMap.set(id, owner.id);
    const createdAt = new Date(now - (i % 180) * 86_400_000);
    const isClosed = stageKey === "WON" || stageKey === "LOST";
    const valueRupees = 50_000 + ((i * 13_700) % 2_500_000);
    return {
      id,
      title: `Perf Deal #${i + 1} — ${pick(COMPANY_PREFIX, i)} ${pick(INDUSTRIES, i)}`,
      valuePaise: BigInt(valueRupees) * 100n,
      currency: "INR",
      stageId,
      expectedCloseDate: new Date(now + ((i % 90) - 30) * 86_400_000),
      closedAt: isClosed ? new Date(createdAt.getTime() + 7 * 86_400_000) : null,
      lostReason: stageKey === "LOST" ? "Budget deferred (benchmark seed)" : null,
      companyId: pick(companyIds, i),
      contactId: pick(contactIds, i),
      ownerId: owner.id,
      createdById: owner.id,
      createdAt,
    };
  });
  await prisma.deal.createMany({ data: dealsData });

  // 5. 50,000 Activities (batched 5,000 per insert)
  console.log("Seeding 50,000 activities…");
  for (let offset = 0; offset < 50_000; offset += 5_000) {
    const batch = Array.from({ length: 5_000 }, (_, j) => {
      const i = offset + j;
      const attachToDeal = i % 2 === 0;
      const dealId = attachToDeal ? pick(dealIds, i) : null;
      const leadId = attachToDeal ? null : pick(leadIds, i);
      const ownerId = dealId
        ? (dealOwnerMap.get(dealId) ?? owners[0]!.id)
        : (leadOwnerMap.get(leadId!) ?? owners[0]!.id);
      const occurredAt = new Date(now - (i % 180) * 86_400_000 - (i % 86_400) * 1000);
      return {
        type: pick(ACTIVITY_TYPES, i),
        subject: `Benchmark activity #${i + 1}`,
        body: "Seeded activity entry for pagination and index performance testing.",
        occurredAt,
        dealId,
        leadId,
        ownerId,
        createdById: ownerId,
        createdAt: occurredAt,
      };
    });
    await prisma.activity.createMany({ data: batch });
  }

  // 6. 1,000 Tasks
  console.log("Seeding 1,000 tasks…");
  const tasksData = Array.from({ length: 1_000 }, (_, i) => {
    const owner = pick(owners, i);
    const status = pick(TASK_STATUSES, i);
    const dayOffset = (i % 30) - 10; // includes overdue, today, and upcoming
    const dueAt = new Date(now + dayOffset * 86_400_000);
    return {
      title: `Follow-up task #${i + 1}`,
      priority: pick(TASK_PRIORITIES, i),
      status,
      completedAt: status === "DONE" ? new Date(now - 3_600_000) : null,
      dueAt,
      assigneeId: owner.id,
      createdById: owner.id,
      dealId: pick(dealIds, i),
    };
  });
  await prisma.task.createMany({ data: tasksData });

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(
    `Perf seed complete in ${elapsed}s: 500 companies, 1,000 contacts, 10,000 leads, 2,000 deals, 50,000 activities, 1,000 tasks.`,
  );
}

main()
  .catch((err) => {
    console.error("Perf seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
