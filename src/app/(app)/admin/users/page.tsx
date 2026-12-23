import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/session-guard";
import type { RoleKeyValue } from "@/lib/permissions";
import { UsersManager } from "@/components/admin/users-manager";

export const metadata: Metadata = {
  title: "Users & Roles",
};

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const actor = await requirePagePermission("users", "manage");

  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Users &amp; Roles
        </h1>
        <p className="text-sm text-slate-600">
          Provision accounts, change roles, disable access, and reset passwords securely.
        </p>
      </div>
      <UsersManager
        currentUserId={actor.id}
        initialUsers={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          isActive: u.isActive,
          mustChangePassword: u.mustChangePassword,
          lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
          createdAt: u.createdAt.toISOString(),
          roleKey: u.role.key as RoleKeyValue,
          roleName: u.role.name,
        }))}
      />
    </div>
  );
}
