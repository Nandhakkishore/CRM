import { describe, expect, it } from "vitest";
import {
  canAssignOthers,
  canCreateRecord,
  canDelete,
  canManageUsers,
  canReadAll,
  canViewAuditLogs,
  hasGrant,
} from "@/lib/permissions";

describe("RBAC Permission Matrix", () => {
  it("SUPER_ADMIN has full permissions across all resources", () => {
    expect(canManageUsers("SUPER_ADMIN")).toBe(true);
    expect(canViewAuditLogs("SUPER_ADMIN")).toBe(true);
    expect(canReadAll("SUPER_ADMIN", "leads")).toBe(true);
    expect(canReadAll("SUPER_ADMIN", "reports")).toBe(true);
    expect(canCreateRecord("SUPER_ADMIN", "leads")).toBe(true);
    expect(canDelete("SUPER_ADMIN", "leads")).toBe(true);
    expect(canDelete("SUPER_ADMIN", "deals")).toBe(true);
    expect(canAssignOthers("SUPER_ADMIN", "leads")).toBe(true);
    expect(canAssignOthers("SUPER_ADMIN", "tasks")).toBe(true);
  });

  it("SALES_MANAGER can manage CRM records and assign, but cannot manage users or view audit logs", () => {
    expect(canManageUsers("SALES_MANAGER")).toBe(false);
    expect(canViewAuditLogs("SALES_MANAGER")).toBe(false);
    expect(canReadAll("SALES_MANAGER", "leads")).toBe(true);
    expect(canReadAll("SALES_MANAGER", "reports")).toBe(true);
    expect(canCreateRecord("SALES_MANAGER", "deals")).toBe(true);
    expect(canDelete("SALES_MANAGER", "leads")).toBe(true);
    expect(canAssignOthers("SALES_MANAGER", "leads")).toBe(true);
    expect(canAssignOthers("SALES_MANAGER", "tasks")).toBe(true);
  });

  it("SALES_EXECUTIVE is restricted to own records, self-assign, no delete, own reports", () => {
    expect(canManageUsers("SALES_EXECUTIVE")).toBe(false);
    expect(canViewAuditLogs("SALES_EXECUTIVE")).toBe(false);
    expect(canReadAll("SALES_EXECUTIVE", "leads")).toBe(false);
    expect(hasGrant("SALES_EXECUTIVE", "leads", "read_own")).toBe(true);
    expect(hasGrant("SALES_EXECUTIVE", "leads", "create")).toBe(true);
    expect(hasGrant("SALES_EXECUTIVE", "leads", "update_own")).toBe(true);
    expect(hasGrant("SALES_EXECUTIVE", "leads", "update_all")).toBe(false);
    expect(hasGrant("SALES_EXECUTIVE", "leads", "convert")).toBe(true);
    expect(canDelete("SALES_EXECUTIVE", "leads")).toBe(false);
    expect(canDelete("SALES_EXECUTIVE", "deals")).toBe(false);
    expect(canAssignOthers("SALES_EXECUTIVE", "leads")).toBe(false);
    expect(hasGrant("SALES_EXECUTIVE", "leads", "assign_self")).toBe(true);
    expect(canAssignOthers("SALES_EXECUTIVE", "tasks")).toBe(false);
    expect(hasGrant("SALES_EXECUTIVE", "tasks", "assign_self")).toBe(true);
    expect(canReadAll("SALES_EXECUTIVE", "reports")).toBe(false);
    expect(hasGrant("SALES_EXECUTIVE", "reports", "read_own")).toBe(true);
  });

  it("VIEWER is strictly read-only across all records and reports", () => {
    expect(canManageUsers("VIEWER")).toBe(false);
    expect(canViewAuditLogs("VIEWER")).toBe(false);
    expect(canReadAll("VIEWER", "leads")).toBe(true);
    expect(canReadAll("VIEWER", "deals")).toBe(true);
    expect(canReadAll("VIEWER", "reports")).toBe(true);
    expect(canCreateRecord("VIEWER", "leads")).toBe(false);
    expect(canCreateRecord("VIEWER", "tasks")).toBe(false);
    expect(hasGrant("VIEWER", "leads", "update")).toBe(false);
    expect(hasGrant("VIEWER", "leads", "convert")).toBe(false);
    expect(canDelete("VIEWER", "leads")).toBe(false);
    expect(canAssignOthers("VIEWER", "leads")).toBe(false);
    expect(hasGrant("VIEWER", "leads", "assign_self")).toBe(false);
  });
});
