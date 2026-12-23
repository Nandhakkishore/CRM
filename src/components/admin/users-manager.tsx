"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Plus, Trash2, UserCheck, UserX } from "lucide-react";
import { ROLE_LABELS, type RoleKeyValue } from "@/lib/permissions";
import { formatDateTimeIST } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roleKey: RoleKeyValue;
  roleName: string;
}

const ROLE_OPTIONS: RoleKeyValue[] = [
  "SUPER_ADMIN",
  "SALES_MANAGER",
  "SALES_EXECUTIVE",
  "VIEWER",
];

export function UsersManager({
  initialUsers,
  currentUserId,
}: {
  initialUsers: AdminUserItem[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [users, setUsers] = React.useState<AdminUserItem[]>(initialUsers);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [resetTarget, setResetTarget] = React.useState<AdminUserItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<AdminUserItem | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  // Create form state (preserves input on error)
  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newRole, setNewRole] = React.useState<RoleKeyValue>("SALES_EXECUTIVE");
  const [newTempPassword, setNewTempPassword] = React.useState("");
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [createFieldErrors, setCreateFieldErrors] = React.useState<Record<string, string[]>>({});
  const [creating, setCreating] = React.useState(false);

  // Reset password form state
  const [resetPassword, setResetPassword] = React.useState("");
  const [resetError, setResetError] = React.useState<string | null>(null);
  const [resetting, setResetting] = React.useState(false);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreateFieldErrors({});
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          roleKey: newRole,
          temporaryPassword: newTempPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error ?? "Failed to create user.");
        if (data.fieldErrors) setCreateFieldErrors(data.fieldErrors);
        return;
      }
      setUsers((prev) => [
        { ...data.user, lastLoginAt: null },
        ...prev,
      ]);
      setCreateOpen(false);
      setNewName("");
      setNewEmail("");
      setNewRole("SALES_EXECUTIVE");
      setNewTempPassword("");
      toast.success("User created. They will be prompted to change their password on first sign-in.");
      router.refresh();
    } catch {
      setCreateError("Network error. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRoleChange(user: AdminUserItem, roleKey: RoleKeyValue) {
    setBusyId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update role.");
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
      toast.success(`Role updated to ${ROLE_LABELS[roleKey]}. Active sessions revoked.`);
      router.refresh();
    } catch {
      toast.error("Network error while updating role.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleActive(user: AdminUserItem) {
    setBusyId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update user status.");
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user : u)));
      toast.success(
        data.user.isActive
          ? `${user.name} enabled.`
          : `${user.name} disabled and signed out of all sessions.`,
      );
      router.refresh();
    } catch {
      toast.error("Network error while updating status.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    setResetting(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ temporaryPassword: resetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data.error ?? "Failed to reset password.");
        return;
      }
      toast.success(`Password reset for ${resetTarget.name}. All sessions revoked.`);
      setResetTarget(null);
      setResetPassword("");
      router.refresh();
    } catch {
      setResetError("Network error. Please try again.");
    } finally {
      setResetting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to delete user.");
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
      toast.success(`${deleteTarget.name} removed.`);
      setDeleteTarget(null);
      router.refresh();
    } catch {
      toast.error("Network error while deleting user.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-600">
          {users.length} active or disabled {users.length === 1 ? "account" : "accounts"}. At least one active Super Admin must always remain.
        </p>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add User
        </Button>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="space-y-3 md:hidden">
        {users.map((u) => {
          const isBusy = busyId === u.id;
          return (
            <Card key={u.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {u.name}
                      {u.id === currentUserId ? (
                        <Badge variant="info" className="ml-2">You</Badge>
                      ) : null}
                    </p>
                    <p className="truncate text-xs text-slate-600">{u.email}</p>
                  </div>
                  <Badge variant={u.isActive ? "success" : "destructive"}>
                    {u.isActive ? "Active" : "Disabled"}
                  </Badge>
                </div>
                {u.mustChangePassword ? (
                  <Badge variant="warning">Temp password</Badge>
                ) : null}
                <div className="space-y-1">
                  <label
                    htmlFor={`mobile-role-${u.id}`}
                    className="text-xs font-medium text-slate-600"
                  >
                    Role
                  </label>
                  <select
                    id={`mobile-role-${u.id}`}
                    value={u.roleKey}
                    disabled={isBusy}
                    onChange={(e) =>
                      void handleRoleChange(u, e.target.value as RoleKeyValue)
                    }
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67] disabled:opacity-50"
                  >
                    {ROLE_OPTIONS.map((rk) => (
                      <option key={rk} value={rk}>
                        {ROLE_LABELS[rk]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                  <span className="text-xs text-slate-600">
                    Last login: {formatDateTimeIST(u.lastLoginAt)}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={isBusy}
                      onClick={() => {
                        setResetTarget(u);
                        setResetPassword("");
                        setResetError(null);
                      }}
                      aria-label={`Reset password for ${u.name}`}
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={isBusy}
                      onClick={() => void handleToggleActive(u)}
                      aria-label={u.isActive ? `Disable ${u.name}` : `Enable ${u.name}`}
                    >
                      {u.isActive ? (
                        <UserX className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5 text-green-700" aria-hidden="true" />
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={isBusy}
                      onClick={() => setDeleteTarget(u)}
                      aria-label={`Delete ${u.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Desktop Table (>= md) */}
      <Card className="hidden overflow-hidden md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((u) => {
                  const isBusy = busyId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {u.name}
                          {u.id === currentUserId ? (
                            <Badge variant="info" className="ml-2">You</Badge>
                          ) : null}
                        </p>
                        <p className="text-xs text-slate-600">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <label htmlFor={`role-${u.id}`} className="sr-only">
                          Role for {u.name}
                        </label>
                        <select
                          id={`role-${u.id}`}
                          value={u.roleKey}
                          disabled={isBusy}
                          onChange={(e) =>
                            void handleRoleChange(u, e.target.value as RoleKeyValue)
                          }
                          className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67] disabled:opacity-50"
                        >
                          {ROLE_OPTIONS.map((rk) => (
                            <option key={rk} value={rk}>
                              {ROLE_LABELS[rk]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={u.isActive ? "success" : "destructive"}>
                            {u.isActive ? "Active" : "Disabled"}
                          </Badge>
                          {u.mustChangePassword ? (
                            <Badge variant="warning">Temp password</Badge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTimeIST(u.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => {
                              setResetTarget(u);
                              setResetPassword("");
                              setResetError(null);
                            }}
                            aria-label={`Reset password for ${u.name}`}
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden xl:inline">Reset</span>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(u)}
                            aria-label={u.isActive ? `Disable ${u.name}` : `Enable ${u.name}`}
                          >
                            {u.isActive ? (
                              <UserX className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5 text-green-700" aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(u)}
                            aria-label={`Delete ${u.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create user account</DialogTitle>
            <DialogDescription>
              Assign a temporary password of at least 12 characters. The user must change it upon first login.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4" noValidate>
            {createError ? (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 border border-red-200">
                {createError}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="new-user-name">Full name</Label>
              <Input
                id="new-user-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              {createFieldErrors.name?.[0] ? (
                <p className="text-xs text-red-700">{createFieldErrors.name[0]}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-user-email">Work email</Label>
              <Input
                id="new-user-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
              />
              {createFieldErrors.email?.[0] ? (
                <p className="text-xs text-red-700">{createFieldErrors.email[0]}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-user-role">Role</Label>
              <select
                id="new-user-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as RoleKeyValue)}
                className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1d6f67]"
              >
                {ROLE_OPTIONS.map((rk) => (
                  <option key={rk} value={rk}>
                    {ROLE_LABELS[rk]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-user-password">Temporary password</Label>
              <Input
                id="new-user-password"
                type="password"
                autoComplete="new-password"
                value={newTempPassword}
                onChange={(e) => setNewTempPassword(e.target.value)}
                required
                minLength={12}
              />
              {createFieldErrors.temporaryPassword?.[0] ? (
                <p className="text-xs text-red-700">{createFieldErrors.temporaryPassword[0]}</p>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Creating…" : "Create user"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Modal */}
      <Dialog open={Boolean(resetTarget)} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset password for {resetTarget?.name}</DialogTitle>
            <DialogDescription>
              All active sessions for this user will be revoked immediately and they must change this password at next login.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            {resetError ? (
              <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 border border-red-200">
                {resetError}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="reset-temp-password">New temporary password, 12+ characters</Label>
              <Input
                id="reset-temp-password"
                type="password"
                autoComplete="new-password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                required
                minLength={12}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={resetting}>
                {resetting ? "Resetting…" : "Reset password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? "user"}?`}
        description="This will deactivate the account, revoke all active sessions immediately, and soft-delete the user while preserving historical audit logs."
        confirmLabel="Delete user"
        destructive
        loading={busyId === deleteTarget?.id}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
