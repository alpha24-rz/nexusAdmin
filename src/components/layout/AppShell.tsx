"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  CreditCard,
  FlaskConical,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNexus } from "@/components/providers/NexusProvider";
import { RoleBadge } from "@/components/ui/Primitives";
import { CommandPalette } from "@/components/layout/CommandPalette";
import type { Permission, RoleId } from "@/types/nexus";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
  section: "Analytics" | "Governance";
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    icon: LayoutDashboard,
    permission: "analytics:read",
    section: "Analytics",
  },
  {
    href: "/analytics",
    label: "Revenue & Cohorts",
    icon: BarChart3,
    permission: "revenue:read",
    section: "Analytics",
  },
  {
    href: "/users",
    label: "Team Directory",
    icon: Users,
    permission: "users:read",
    section: "Governance",
  },
  {
    href: "/roles",
    label: "Roles & RBAC",
    icon: ShieldCheck,
    permission: "roles:read",
    section: "Governance",
  },
  {
    href: "/billing",
    label: "Billing & Usage",
    icon: CreditCard,
    permission: "billing:read",
    section: "Governance",
  },
  {
    href: "/audit",
    label: "Audit Logs",
    icon: ScrollText,
    permission: "audit:read",
    section: "Governance",
  },
  {
    href: "/settings",
    label: "Settings & Keys",
    icon: Settings,
    permission: "settings:read",
    section: "Governance",
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    personas,
    roles,
    alerts,
    loading,
    switchingRole,
    canImpersonate,
    isSimulating,
    simulatedFrom,
    theme,
    toggleTheme,
    can,
    switchRole,
    revertSimulation,
    signOut,
    toasts,
    dismissToast,
    pauseToast,
    resumeToast,
    setCommandOpen,
  } = useNexus();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const roleMenuRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!loading && !user && pathname !== "/login") {
      router.replace("/login");
    }
  }, [loading, pathname, router, user]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRoleMenuOpen(false);
        setAlertsOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      mobileCloseRef.current?.focus();
    }
  }, [mobileOpen]);

  if (pathname === "/login") {
    return (
      <>
        {children}
        <ToastStack
          toasts={toasts}
          onDismiss={dismissToast}
          onPause={pauseToast}
          onResume={resumeToast}
        />
      </>
    );
  }

  if (!loading && !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-secondary">
        Redirecting to NexusAdmin Sign In...
      </div>
    );
  }

  const sections: ("Analytics" | "Governance")[] = ["Analytics", "Governance"];
  const activeRoleName = user ? roles?.[user.role]?.name ?? user.role : "";
  const highSeverityAlertCount = alerts.filter(
    (a) => a.severity === "danger" || a.severity === "warning"
  ).length;

  const renderSidebarBody = (isMobile = false) => {
    const isCollapsed = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col overflow-hidden bg-rail text-rail-ink">
        {/* Brand header — logo center locked at x=34px in both expanded & collapsed states */}
        <div className="flex h-14 items-center border-b border-rail-line px-[18px]">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex min-w-0 items-center gap-2.5 overflow-hidden rounded-sm"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand text-white">
              <svg
                viewBox="0 0 24 24"
                className="h-4.5 w-4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M4 17V7l8 10V7" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 7l4 5-4 5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div
              aria-hidden={isCollapsed}
              className={cn(
                "min-w-0 overflow-hidden whitespace-nowrap transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
                isCollapsed
                  ? "pointer-events-none -translate-x-1 opacity-0"
                  : "translate-x-0 opacity-100"
              )}
            >
              <div className="truncate text-sm font-semibold tracking-tight text-rail-ink">
                NexusAdmin
              </div>
              <div className="truncate text-xs text-rail-muted">
                Control Plane
              </div>
            </div>
          </Link>

          {isMobile && (
            <button
              ref={mobileCloseRef}
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileOpen(false)}
              className="ml-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-rail-muted hover:bg-rail-surface hover:text-rail-ink cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation — icons locked at x=34px center (12px nav pad + 14px link pad + 8px half-icon) */}
        <nav
          className="flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-3 py-4"
          aria-label="Workspace navigation"
        >
          {sections.map((section) => (
            <div key={section}>
              {/* Fixed-height header slot prevents vertical jump when collapsing */}
              <div className="relative mb-1.5 flex h-4 items-center">
                <span
                  aria-hidden={isCollapsed}
                  className={cn(
                    "whitespace-nowrap pl-[14px] text-xs font-semibold uppercase tracking-wider text-rail-muted transition-opacity duration-200 ease-out motion-reduce:transition-none",
                    isCollapsed ? "pointer-events-none opacity-0" : "opacity-100"
                  )}
                >
                  {section}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute left-[12px] top-1/2 h-px w-5 -translate-y-1/2 bg-rail-line transition-opacity duration-200 ease-out motion-reduce:transition-none",
                    isCollapsed ? "opacity-100" : "opacity-0"
                  )}
                />
              </div>
              <div className="space-y-0.5">
                {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  const showRestricted = !loading && Boolean(user) && !can(item.permission);
                  const Icon = item.icon;
                  const tooltipText = showRestricted
                    ? `${item.label} (Restricted)`
                    : item.label;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-current={active ? "page" : undefined}
                      aria-label={isCollapsed ? tooltipText : undefined}
                      title={isCollapsed ? tooltipText : undefined}
                      className={cn(
                        "group relative flex min-h-9 items-center gap-2.5 overflow-hidden rounded-md px-[14px] py-2 text-sm font-medium transition-colors duration-150",
                        active
                          ? "bg-rail-active text-rail-active-ink"
                          : showRestricted
                          ? "text-rail-muted hover:bg-rail-surface hover:text-rail-ink"
                          : "text-rail-ink/90 hover:bg-rail-surface hover:text-rail-ink"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-rail-active-ink" : "text-rail-muted group-hover:text-rail-ink"
                        )}
                        aria-hidden="true"
                      />
                      <span
                        aria-hidden={isCollapsed}
                        className={cn(
                          "min-w-0 flex-1 truncate whitespace-nowrap transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
                          isCollapsed
                            ? "pointer-events-none -translate-x-1 opacity-0"
                            : "translate-x-0 opacity-100"
                        )}
                      >
                        {item.label}
                      </span>
                      {showRestricted && (
                        <>
                          <Lock
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 text-rail-lock transition-opacity duration-150 motion-reduce:transition-none",
                              isCollapsed ? "pointer-events-none opacity-0" : "opacity-100"
                            )}
                            aria-hidden={isCollapsed}
                            aria-label={isCollapsed ? undefined : "Restricted for active role"}
                          />
                          <span
                            className={cn(
                              "pointer-events-none absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-rail-lock transition-opacity duration-200 motion-reduce:transition-none",
                              isCollapsed ? "opacity-100" : "opacity-0"
                            )}
                            aria-hidden="true"
                          />
                        </>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* User Footer — avatar center locked at x=34px (12px outer + 6px inner + 16px half-avatar) */}
        <div className="border-t border-rail-line p-3">
          {user && (
            <div className="flex items-center gap-2.5 overflow-hidden rounded-sm px-1.5 py-1">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: user.avatarColor }}
                title={isCollapsed ? `${user.name} · ${user.department}` : undefined}
              >
                {user.avatarInitials}
              </div>
              <div
                aria-hidden={isCollapsed}
                className={cn(
                  "min-w-0 flex-1 overflow-hidden whitespace-nowrap transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none",
                  isCollapsed
                    ? "pointer-events-none -translate-x-1 opacity-0"
                    : "translate-x-0 opacity-100"
                )}
              >
                <div className="truncate text-xs font-semibold text-rail-ink">
                  {user.name}
                </div>
                <div className="truncate text-xs text-rail-muted">
                  {user.department}
                </div>
              </div>
              <button
                type="button"
                onClick={signOut}
                title="Sign out"
                aria-label="Sign out"
                aria-hidden={isCollapsed}
                tabIndex={isCollapsed ? -1 : undefined}
                className={cn(
                  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-rail-muted hover:bg-rail-surface hover:text-rail-danger transition-[opacity,color,background-color] duration-150 cursor-pointer motion-reduce:transition-none",
                  isCollapsed ? "pointer-events-none opacity-0" : "opacity-100"
                )}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Skip to main content */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-brand focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "sticky top-0 z-40 hidden h-screen shrink-0 border-r border-rail-line transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:block",
          collapsed ? "w-[68px]" : "w-[244px]"
        )}
      >
        {renderSidebarBody(false)}

        {/* Top Rail-Edge Collapse / Expand Toggle */}
        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed((c) => !c)}
          className="absolute right-0 top-7 z-10 inline-flex h-6 w-6 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-line-strong bg-surface text-ink-secondary shadow-sm transition-colors duration-150 hover:border-brand hover:bg-elevated hover:text-ink cursor-pointer"
        >
          <ChevronLeft
            className={cn(
              "h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              collapsed && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-[264px] border-r border-rail-line">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Chrome Stack (View As Banner + Topbar stay anchored together) */}
        <div className="sticky top-0 z-30">
          {/* Conditional Super Admin View As Bar */}
          {isSimulating && user && simulatedFrom && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-sandbox-line bg-sandbox-bg px-4 py-2 text-xs text-sandbox-ink lg:px-6"
            >
              <div className="flex items-center gap-2 min-w-0">
                <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="font-semibold">View As Mode</span>
                <span className="truncate">
                  Impersonating <strong>{activeRoleName}</strong> ({user.name} ·{" "}
                  {user.permissions.length}/16 entitlements) · Audited as{" "}
                  <strong>{simulatedFrom.name}</strong>
                </span>
              </div>
              <button
                type="button"
                disabled={switchingRole}
                onClick={revertSimulation}
                className="inline-flex min-h-7 items-center gap-1.5 rounded border border-sandbox-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-elevated cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Exit View As ({simulatedFrom.roleName})
              </button>
            </div>
          )}

          {/* Topbar */}
          <header className="flex h-14 items-center justify-between gap-2 border-b border-line bg-surface px-4 lg:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-secondary hover:bg-elevated hover:text-ink lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="flex h-9 min-w-9 items-center justify-between gap-3 rounded-md border border-line-strong bg-canvas px-2.5 text-xs text-ink-secondary transition-colors hover:border-brand hover:text-ink cursor-pointer sm:w-[270px] sm:px-3"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                <span className="hidden truncate sm:inline">
                  Search views, filters, actions…
                </span>
              </span>
              <kbd className="hidden rounded border border-line-strong bg-surface px-1.5 py-0.5 font-mono text-xs text-ink-secondary sm:inline">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Super Admin View As Switcher (strictly hidden for non-Super Admin sessions) */}
            {user && canImpersonate ? (
              <div className="relative" ref={roleMenuRef}>
                <button
                  type="button"
                  disabled={switchingRole}
                  onClick={() => setRoleMenuOpen((o) => !o)}
                  aria-expanded={roleMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Super Admin View As role menu"
                  className="flex h-9 items-center gap-2 rounded-md border border-line-strong bg-surface px-2.5 text-xs transition-colors hover:bg-elevated cursor-pointer disabled:opacity-60"
                >
                  <span className="hidden text-ink-secondary md:inline">
                    {isSimulating ? "View As:" : "Role:"}
                  </span>
                  <RoleBadge role={user.role} size="xs" />
                  {switchingRole ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  )}
                </button>

                {roleMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Super Admin View As role menu"
                    className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-line-strong bg-surface shadow-xl"
                  >
                    <div className="border-b border-line px-3.5 py-2.5">
                      <div className="text-xs font-semibold text-ink">
                        Super Admin View As
                      </div>
                      <p className="mt-0.5 text-xs text-ink-secondary">
                        Impersonate a role to verify live API &amp; UI entitlements. Audited under your Super Admin identity.
                      </p>
                    </div>
                    <div className="p-1.5">
                      {personas.map((persona) => {
                        const isCurrent = user.id === persona.id;
                        return (
                          <button
                            key={persona.id}
                            role="menuitemradio"
                            aria-checked={isCurrent}
                            type="button"
                            onClick={() => {
                              setRoleMenuOpen(false);
                              if (!isCurrent) {
                                switchRole({ role: persona.role as RoleId });
                              }
                            }}
                            className={cn(
                              "flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer",
                              isCurrent ? "bg-brand-soft" : "hover:bg-elevated"
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                                style={{ backgroundColor: persona.avatarColor }}
                              >
                                {persona.avatarInitials}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-xs font-semibold text-ink">
                                    {persona.roleName}
                                  </span>
                                  <span className="font-mono text-xs text-ink-muted tabular-nums">
                                    {persona.permissionCount}/16
                                  </span>
                                </div>
                                <div className="truncate text-xs text-ink-secondary">
                                  {persona.name}
                                </div>
                              </div>
                            </div>
                            {isCurrent && (
                              <Check className="h-4 w-4 shrink-0 text-brand-ink" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : user ? (
              <div
                className="flex h-9 items-center gap-2 rounded-md border border-line bg-elevated/55 px-2.5 text-xs"
                title={`Signed in as ${activeRoleName} (${user.permissions.length}/16 entitlements)`}
              >
                <span className="hidden text-ink-secondary md:inline">Role:</span>
                <RoleBadge role={user.role} size="xs" />
              </div>
            ) : null}

            {/* Live Store Alerts Popover */}
            <div className="relative" ref={alertsRef}>
              <button
                type="button"
                aria-label={`Workspace alerts (${alerts.length})`}
                aria-expanded={alertsOpen}
                aria-haspopup="dialog"
                onClick={() => setAlertsOpen((o) => !o)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-secondary hover:bg-elevated hover:text-ink cursor-pointer"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {highSeverityAlertCount > 0 && (
                  <span
                    className="absolute right-2 top-2 h-2 w-2 rounded-full bg-danger"
                    aria-hidden="true"
                  />
                )}
              </button>

              {alertsOpen && (
                <div
                  role="dialog"
                  aria-label="Active workspace alerts"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-line-strong bg-surface shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-ink">
                      Active Workspace Signals
                    </span>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {alerts.length} live
                    </span>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-ink-secondary">
                      No active alerts for your role scope.
                    </div>
                  ) : (
                    <div className="divide-y divide-line">
                      {alerts.map((al) => (
                        <Link
                          key={al.id}
                          href={al.href}
                          onClick={() => setAlertsOpen(false)}
                          className="block px-3.5 py-3 transition-colors hover:bg-elevated/60"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                              {al.severity === "danger" && (
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0 text-danger"
                                  aria-hidden="true"
                                />
                              )}
                              {al.title}
                            </span>
                            <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                              {al.meta}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                            {al.detail}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "daylight"} mode`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-line-strong bg-surface text-ink-secondary hover:bg-elevated hover:text-ink cursor-pointer"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          </header>
        </div>

        {/* Main Content */}
        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          {children}
        </main>
      </div>

      <CommandPalette />
      <ToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        onPause={pauseToast}
        onResume={resumeToast}
      />
    </div>
  );
}

function ToastStack({
  toasts,
  onDismiss,
  onPause,
  onResume,
}: {
  toasts: { id: string; title: string; description?: string; variant: string }[];
  onDismiss: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-88 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((t) => {
        const isAlert = t.variant === "error" || t.variant === "warning";
        const accent =
          t.variant === "error"
            ? "border-danger-line bg-surface"
            : t.variant === "success"
            ? "border-pos-line bg-surface"
            : t.variant === "warning"
            ? "border-warn-line bg-surface"
            : "border-info-line bg-surface";

        return (
          <div
            key={t.id}
            role={isAlert ? "alert" : "status"}
            aria-live={isAlert ? "assertive" : "polite"}
            onMouseEnter={() => onPause(t.id)}
            onMouseLeave={() => onResume(t.id)}
            onFocus={() => onPause(t.id)}
            onBlur={() => onResume(t.id)}
            className={cn(
              "flex items-start justify-between gap-2 rounded-lg border p-3.5 shadow-xl",
              accent
            )}
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink">{t.title}</div>
              {t.description && (
                <div className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {t.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-secondary hover:bg-elevated hover:text-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
