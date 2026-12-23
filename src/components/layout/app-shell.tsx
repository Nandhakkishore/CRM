"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  Contact2,
  FileText,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { PulseLogo } from "@/components/brand/pulse-logo";
import { GlobalSearch } from "@/components/layout/global-search";
import {
  ROLE_LABELS,
  canCreateRecord,
  canManageUsers,
  canViewAuditLogs,
  type RoleKeyValue,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/layout/breadcrumbs";

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: RoleKeyValue;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  visible: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return (parts[0] ?? "U").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

function getBreadcrumbsFromPath(pathname: string): BreadcrumbItem[] {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0 || (segments.length === 1 && segments[0] === "dashboard")) {
    return [{ label: "Dashboard" }];
  }

  const labelMap: Record<string, string> = {
    dashboard: "Dashboard",
    leads: "Leads",
    companies: "Companies",
    contacts: "Contacts",
    pipeline: "Pipeline",
    deals: "Deals",
    tasks: "Tasks",
    reports: "Reports",
    notifications: "Notifications",
    settings: "Settings",
    profile: "Profile",
    admin: "Admin",
    users: "Users & Roles",
    "audit-logs": "Audit Logs",
    new: "New",
  };

  const items: BreadcrumbItem[] = [{ label: "Dashboard", href: "/dashboard" }];
  let current = "";
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    current += `/${seg}`;
    if (seg === "dashboard") continue;
    const isUuidLike = /^[0-9a-f-]{20,}$/i.test(seg);
    const label = isUuidLike ? "Details" : (labelMap[seg] ?? seg);
    items.push({
      label,
      href: i < segments.length - 1 ? current : undefined,
    });
  }
  return items;
}

export function AppShell({
  user,
  unreadNotifications = 0,
  children,
}: {
  user: ShellUser;
  unreadNotifications?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const canCreate = canCreateRecord(user.role, "leads");
  const showUsers = canManageUsers(user.role);
  const showAudit = canViewAuditLogs(user.role);
  const initials = getInitials(user.name);

  const primaryNav: NavItem[] = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, visible: true },
    { label: "Leads", href: "/leads", icon: Users, visible: true },
    { label: "Companies", href: "/companies", icon: Building2, visible: true },
    { label: "Contacts", href: "/contacts", icon: Contact2, visible: true },
    { label: "Pipeline", href: "/pipeline", icon: Kanban, visible: true },
    { label: "Tasks", href: "/tasks", icon: CheckSquare, visible: true },
    { label: "Reports", href: "/reports", icon: BarChart3, visible: true },
  ];

  const adminNav: NavItem[] = [
    { label: "Users & Roles", href: "/admin/users", icon: ShieldCheck, visible: showUsers },
    { label: "Audit Logs", href: "/admin/audit-logs", icon: FileText, visible: showAudit },
  ].filter((n) => n.visible);

  const breadcrumbs = getBreadcrumbsFromPath(pathname);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-6 px-3 py-5">
      <div className="space-y-1">
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5c6664]">
          Workspace
        </p>
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-[#e1eeeb] text-[#0e4d47]"
                  : "text-[#3f4a48] hover:bg-[#e5e2da]/70 hover:text-[#1e2524]",
              )}
            >
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#14635c]"
                />
              ) : null}
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  active ? "text-[#14635c]" : "text-[#5c6664] group-hover:text-[#1e2524]",
                )}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {adminNav.length > 0 ? (
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5c6664]">
            Administration
          </p>
          {adminNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#e1eeeb] text-[#0e4d47]"
                    : "text-[#3f4a48] hover:bg-[#e5e2da]/70 hover:text-[#1e2524]",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-[#14635c]"
                  />
                ) : null}
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    active ? "text-[#14635c]" : "text-[#5c6664] group-hover:text-[#1e2524]",
                  )}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </nav>
  );

  const renderUserCard = () => (
    <div className="border-t border-[#dedad0] p-3.5">
      <Link
        href="/settings/profile"
        className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[#e5e2da]/70"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#14635c] text-xs font-bold text-white">
          {initials}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#1e2524]">{user.name}</p>
          <p className="truncate text-xs text-[#4e5957]">{ROLE_LABELS[user.role]}</p>
        </div>
      </Link>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f6f5f2] text-[#1e2524]">
      {/* Calm Warm Stone Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[#efede7] border-r border-[#dfdbd0]">
        <div className="flex h-16 items-center border-b border-[#dedad0] px-5">
          <Link href="/dashboard" aria-label="PulseCRM home" className="min-w-0">
            <PulseLogo size="md" />
          </Link>
        </div>
        {renderNavLinks()}
        {renderUserCard()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#1e2524]/35 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative flex w-72 max-w-[85vw] flex-col bg-[#efede7] border-r border-[#dfdbd0] shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-[#dedad0] px-4">
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                aria-label="PulseCRM home"
              >
                <PulseLogo size="sm" />
              </Link>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
            {renderUserCard()}
          </div>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-[#e3dfd6] bg-[#f6f5f2]/90 backdrop-blur-md px-3 sm:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden shrink-0"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </Button>

          <div className="min-w-0 flex-1">
            <Breadcrumbs items={breadcrumbs} />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <GlobalSearch />

            {canCreate ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" aria-label="Quick create">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Add</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Quick actions</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/leads/new">Add lead</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/companies/new">Add company</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/contacts/new">Add contact</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/deals/new">Add deal</Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href="/tasks?new=1">Add task</Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}

            <Button
              variant="ghost"
              size="icon-sm"
              className="relative"
              aria-label={`Notifications${unreadNotifications > 0 ? `, ${unreadNotifications} unread` : ""}`}
              asChild
            >
              <Link href="/notifications">
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications > 0 ? (
                  <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-[#b84a4a] ring-2 ring-[#f6f5f2]" />
                ) : null}
              </Link>
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="gap-2 px-1.5" aria-label="Account menu">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#14635c] text-xs font-bold text-white">
                    {initials}
                  </span>
                  <span className="hidden xl:inline max-w-[140px] truncate text-sm font-semibold text-[#1e2524]">
                    {user.name}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="truncate text-sm font-semibold text-[#1e2524]">{user.name}</p>
                    <p className="truncate text-xs text-[#525c5a]">{user.email}</p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings/profile">Profile &amp; Password</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-[#8c3232] hover:bg-[#f9ecec] focus-visible:bg-[#f9ecec] focus-visible:outline-none"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1480px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
