export type RoleKeyValue =
  | "SUPER_ADMIN"
  | "SALES_MANAGER"
  | "SALES_EXECUTIVE"
  | "VIEWER";

export type Resource =
  | "users"
  | "roles"
  | "audit_logs"
  | "leads"
  | "companies"
  | "contacts"
  | "deals"
  | "activities"
  | "tasks"
  | "reports";

export type Action =
  | "read"
  | "read_all"
  | "read_own"
  | "create"
  | "update"
  | "update_all"
  | "update_own"
  | "delete"
  | "assign_all"
  | "assign_self"
  | "convert"
  | "manage";

export interface PermissionEntry {
  resource: Resource;
  action: Action;
  description: string;
}

export const ALL_PERMISSIONS: readonly PermissionEntry[] = [
  { resource: "users", action: "manage", description: "Create, update, disable users and assign roles" },
  { resource: "roles", action: "manage", description: "Manage role assignments" },
  { resource: "audit_logs", action: "read_all", description: "View append-only audit logs" },

  { resource: "leads", action: "read_all", description: "View all leads" },
  { resource: "leads", action: "read_own", description: "View own/assigned leads" },
  { resource: "leads", action: "create", description: "Create leads" },
  { resource: "leads", action: "update_all", description: "Edit all leads" },
  { resource: "leads", action: "update_own", description: "Edit own/assigned leads" },
  { resource: "leads", action: "delete", description: "Soft delete leads" },
  { resource: "leads", action: "assign_all", description: "Assign leads to any active user" },
  { resource: "leads", action: "assign_self", description: "Assign leads to self only" },
  { resource: "leads", action: "convert", description: "Convert leads to company/contact/deal" },

  { resource: "companies", action: "read_all", description: "View all companies" },
  { resource: "companies", action: "read_own", description: "View own companies" },
  { resource: "companies", action: "create", description: "Create companies" },
  { resource: "companies", action: "update_all", description: "Edit all companies" },
  { resource: "companies", action: "update_own", description: "Edit own companies" },
  { resource: "companies", action: "delete", description: "Soft delete companies" },

  { resource: "contacts", action: "read_all", description: "View all contacts" },
  { resource: "contacts", action: "read_own", description: "View own contacts" },
  { resource: "contacts", action: "create", description: "Create contacts" },
  { resource: "contacts", action: "update_all", description: "Edit all contacts" },
  { resource: "contacts", action: "update_own", description: "Edit own contacts" },
  { resource: "contacts", action: "delete", description: "Soft delete contacts" },

  { resource: "deals", action: "read_all", description: "View all deals" },
  { resource: "deals", action: "read_own", description: "View own deals" },
  { resource: "deals", action: "create", description: "Create deals" },
  { resource: "deals", action: "update_all", description: "Edit all deals and change stages" },
  { resource: "deals", action: "update_own", description: "Edit own deals and change stages" },
  { resource: "deals", action: "delete", description: "Soft delete deals" },

  { resource: "activities", action: "read_all", description: "View all activities" },
  { resource: "activities", action: "read_own", description: "View own activities" },
  { resource: "activities", action: "create", description: "Log activities" },
  { resource: "activities", action: "update_all", description: "Edit all activities" },
  { resource: "activities", action: "update_own", description: "Edit own activities" },
  { resource: "activities", action: "delete", description: "Soft delete activities" },

  { resource: "tasks", action: "read_all", description: "View all tasks" },
  { resource: "tasks", action: "read_own", description: "View own/assigned tasks" },
  { resource: "tasks", action: "create", description: "Create tasks" },
  { resource: "tasks", action: "update_all", description: "Edit all tasks" },
  { resource: "tasks", action: "update_own", description: "Edit own/assigned tasks" },
  { resource: "tasks", action: "delete", description: "Soft delete tasks" },
  { resource: "tasks", action: "assign_all", description: "Assign tasks to any active user" },
  { resource: "tasks", action: "assign_self", description: "Assign tasks to self only" },

  { resource: "reports", action: "read_all", description: "View reports across all owners" },
  { resource: "reports", action: "read_own", description: "View reports for own records only" },
] as const;

const SUPER_ADMIN_GRANTS = ALL_PERMISSIONS.map((p) => `${p.resource}:${p.action}`);

const SALES_MANAGER_GRANTS = ALL_PERMISSIONS.filter(
  (p) => p.resource !== "users" && p.resource !== "roles" && p.resource !== "audit_logs",
).map((p) => `${p.resource}:${p.action}`);

const SALES_EXECUTIVE_GRANTS = [
  "leads:read_own",
  "leads:create",
  "leads:update_own",
  "leads:assign_self",
  "leads:convert",
  "companies:read_own",
  "companies:create",
  "companies:update_own",
  "contacts:read_own",
  "contacts:create",
  "contacts:update_own",
  "deals:read_own",
  "deals:create",
  "deals:update_own",
  "activities:read_own",
  "activities:create",
  "activities:update_own",
  "tasks:read_own",
  "tasks:create",
  "tasks:update_own",
  "tasks:assign_self",
  "reports:read_own",
];

const VIEWER_GRANTS = [
  "leads:read_all",
  "companies:read_all",
  "contacts:read_all",
  "deals:read_all",
  "activities:read_all",
  "tasks:read_all",
  "reports:read_all",
];

export const ROLE_PERMISSION_GRANTS: Record<RoleKeyValue, readonly string[]> = {
  SUPER_ADMIN: SUPER_ADMIN_GRANTS,
  SALES_MANAGER: SALES_MANAGER_GRANTS,
  SALES_EXECUTIVE: SALES_EXECUTIVE_GRANTS,
  VIEWER: VIEWER_GRANTS,
};

const ROLE_SETS: Record<RoleKeyValue, Set<string>> = {
  SUPER_ADMIN: new Set(SUPER_ADMIN_GRANTS),
  SALES_MANAGER: new Set(SALES_MANAGER_GRANTS),
  SALES_EXECUTIVE: new Set(SALES_EXECUTIVE_GRANTS),
  VIEWER: new Set(VIEWER_GRANTS),
};

/** Checks explicit permission grant (deny-by-default). */
export function hasGrant(role: RoleKeyValue, resource: Resource, action: Action): boolean {
  const set = ROLE_SETS[role];
  if (!set) return false;
  if (action === "read") {
    return set.has(`${resource}:read_all`) || set.has(`${resource}:read_own`);
  }
  if (action === "update") {
    return set.has(`${resource}:update_all`) || set.has(`${resource}:update_own`);
  }
  return set.has(`${resource}:${action}`);
}

export function canReadAll(role: RoleKeyValue, resource: Resource): boolean {
  return ROLE_SETS[role]?.has(`${resource}:read_all`) ?? false;
}

export function canUpdateAll(role: RoleKeyValue, resource: Resource): boolean {
  return ROLE_SETS[role]?.has(`${resource}:update_all`) ?? false;
}

export function canDelete(role: RoleKeyValue, resource: Resource): boolean {
  return ROLE_SETS[role]?.has(`${resource}:delete`) ?? false;
}

export function canAssignOthers(role: RoleKeyValue, resource: "leads" | "tasks"): boolean {
  return ROLE_SETS[role]?.has(`${resource}:assign_all`) ?? false;
}

export function canManageUsers(role: RoleKeyValue): boolean {
  return ROLE_SETS[role]?.has("users:manage") ?? false;
}

export function canViewAuditLogs(role: RoleKeyValue): boolean {
  return ROLE_SETS[role]?.has("audit_logs:read_all") ?? false;
}

export function canCreateRecord(role: RoleKeyValue, resource: Resource): boolean {
  return ROLE_SETS[role]?.has(`${resource}:create`) ?? false;
}

export const ROLE_LABELS: Record<RoleKeyValue, string> = {
  SUPER_ADMIN: "Super Admin",
  SALES_MANAGER: "Sales Manager",
  SALES_EXECUTIVE: "Sales Executive",
  VIEWER: "Viewer",
};
