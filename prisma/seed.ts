import fs from "node:fs";
import path from "node:path";
import { PrismaClient, RoleKey, StageKey } from "@prisma/client";
import { hashPassword } from "../src/lib/security/password";
import { normalizeEmail } from "../src/lib/normalize";
import {
  ALL_PERMISSIONS,
  ROLE_LABELS,
  ROLE_PERMISSION_GRANTS,
  type RoleKeyValue,
} from "../src/lib/permissions";

// Load .env if present (Node 20.12+/22+/26 native, avoids extra dotenv dep)
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const prisma = new PrismaClient();

const ROLE_DESCRIPTIONS: Record<RoleKeyValue, string> = {
  SUPER_ADMIN: "Full access including user management, roles, and audit logs.",
  SALES_MANAGER: "View, edit, delete, and assign all CRM records and view all reports.",
  SALES_EXECUTIVE: "Manage own/assigned leads, customers, deals, tasks, and view own reports.",
  VIEWER: "Read-only access to all CRM records and reports.",
};

const PIPELINE_STAGES: Array<{
  key: StageKey;
  name: string;
  sortOrder: number;
  isClosed: boolean;
  isWon: boolean;
  isLost: boolean;
}> = [
  { key: StageKey.NEW, name: "New", sortOrder: 1, isClosed: false, isWon: false, isLost: false },
  { key: StageKey.QUALIFIED, name: "Qualified", sortOrder: 2, isClosed: false, isWon: false, isLost: false },
  { key: StageKey.PROPOSAL, name: "Proposal", sortOrder: 3, isClosed: false, isWon: false, isLost: false },
  { key: StageKey.WON, name: "Won", sortOrder: 4, isClosed: true, isWon: true, isLost: false },
  { key: StageKey.LOST, name: "Lost", sortOrder: 5, isClosed: true, isWon: false, isLost: true },
];

async function seedRolesAndPermissions() {
  const roleMap = new Map<RoleKeyValue, string>();

  for (const key of Object.keys(ROLE_LABELS) as RoleKeyValue[]) {
    const role = await prisma.role.upsert({
      where: { key: key as RoleKey },
      update: {
        name: ROLE_LABELS[key],
        description: ROLE_DESCRIPTIONS[key],
      },
      create: {
        key: key as RoleKey,
        name: ROLE_LABELS[key],
        description: ROLE_DESCRIPTIONS[key],
      },
    });
    roleMap.set(key, role.id);
  }

  const permMap = new Map<string, string>();
  for (const perm of ALL_PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: {
        resource_action: {
          resource: perm.resource,
          action: perm.action,
        },
      },
      update: { description: perm.description },
      create: {
        resource: perm.resource,
        action: perm.action,
        description: perm.description,
      },
    });
    permMap.set(`${perm.resource}:${perm.action}`, row.id);
  }

  for (const [roleKey, grants] of Object.entries(ROLE_PERMISSION_GRANTS) as Array<
    [RoleKeyValue, readonly string[]]
  >) {
    const roleId = roleMap.get(roleKey);
    if (!roleId) continue;

    for (const grantKey of grants) {
      const permissionId = permMap.get(grantKey);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId, permissionId },
        },
        update: {},
        create: { roleId, permissionId },
      });
    }
  }

  return roleMap;
}

async function seedPipelineStages() {
  for (const stage of PIPELINE_STAGES) {
    await prisma.pipelineStage.upsert({
      where: { key: stage.key },
      update: {
        name: stage.name,
        sortOrder: stage.sortOrder,
        isClosed: stage.isClosed,
        isWon: stage.isWon,
        isLost: stage.isLost,
      },
      create: stage,
    });
  }
}

async function seedDemoUsers(roleMap: Map<RoleKeyValue, string>) {
  if (process.env.NODE_ENV === "production") {
    console.warn("Skipping demo users: NODE_ENV is production.");
    return;
  }
  if (process.env.SEED_DEMO_USERS !== "true") {
    console.log("SEED_DEMO_USERS is not true; skipping demo user creation.");
    return;
  }

  const demoPassword = process.env.DEMO_USER_PASSWORD;
  if (!demoPassword || demoPassword.length < 12) {
    throw new Error(
      "DEMO_USER_PASSWORD must be set and at least 12 characters long when SEED_DEMO_USERS=true.",
    );
  }

  const passwordHash = await hashPassword(demoPassword);

  const demoUsers: Array<{ name: string; email: string; role: RoleKeyValue }> = [
    {
      name: "Ananya Rao",
      email: process.env.DEMO_ADMIN_EMAIL ?? "admin@crm.local",
      role: "SUPER_ADMIN",
    },
    {
      name: "Vikram Nair",
      email: process.env.DEMO_MANAGER_EMAIL ?? "manager@crm.local",
      role: "SALES_MANAGER",
    },
    {
      name: "Priya Menon",
      email: process.env.DEMO_EXEC_EMAIL ?? "exec1@crm.local",
      role: "SALES_EXECUTIVE",
    },
    {
      name: "Arjun Verma",
      email: process.env.DEMO_EXEC2_EMAIL ?? "exec2@crm.local",
      role: "SALES_EXECUTIVE",
    },
    {
      name: "Meera Iyer",
      email: process.env.DEMO_VIEWER_EMAIL ?? "viewer@crm.local",
      role: "VIEWER",
    },
  ];

  for (const user of demoUsers) {
    const emailNormalized = normalizeEmail(user.email);
    const roleId = roleMap.get(user.role);
    if (!roleId) continue;

    const existing = await prisma.user.findFirst({
      where: { emailNormalized, deletedAt: null },
      select: { id: true },
    });

    if (!existing) {
      await prisma.user.create({
        data: {
          name: user.name,
          email: emailNormalized,
          emailNormalized,
          passwordHash,
          roleId,
          isActive: true,
          mustChangePassword: false,
        },
      });
      console.log(`Seeded demo user: ${emailNormalized} (${user.role})`);
    } else {
      await prisma.user.update({
        where: { id: existing.id },
        data: { name: user.name, roleId, isActive: true },
      });
      console.log(`Updated demo user: ${emailNormalized} (${user.role})`);
    }
  }
}

async function main() {
  const roleMap = await seedRolesAndPermissions();
  await seedPipelineStages();
  await seedDemoUsers(roleMap);
  console.log("Database seed completed.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
