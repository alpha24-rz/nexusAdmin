"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  Filter,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import type { Permission, RoleId } from "@/types/nexus";

interface CommandItem {
  id: string;
  group: "Navigation" | "Overview Views" | "Super Admin View As" | "Workspace Actions";
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  locked?: boolean;
  onSelect: () => void;
}

export function CommandPalette() {
  const { commandOpen } = useNexus();
  if (!commandOpen) return null;
  return <CommandPaletteDialog />;
}

function CommandPaletteDialog() {
  const router = useRouter();
  const {
    setCommandOpen,
    can,
    personas,
    user,
    canImpersonate,
    isSimulating,
    switchRole,
    revertSimulation,
    theme,
    toggleTheme,
    signOut,
  } = useNexus();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    prevFocusRef.current = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => inputRef.current?.focus(), 15);
    return () => {
      clearTimeout(timer);
      prevFocusRef.current?.focus?.();
    };
  }, []);

  const items = useMemo<CommandItem[]>(() => {
    const navItems: {
      href: string;
      label: string;
      hint: string;
      permission: Permission;
      icon: React.ComponentType<{ className?: string }>;
    }[] = [
      { href: "/", label: "Executive Overview", hint: "MRR, At-Risk ARR & RBAC Clearance", permission: "analytics:read", icon: LayoutDashboard },
      { href: "/analytics", label: "Revenue & Cohorts", hint: "Retention heatmap, channels & ARR forecaster", permission: "revenue:read", icon: BarChart3 },
      { href: "/users", label: "Team Directory", hint: "Seats, MFA adoption, and role assignments", permission: "users:read", icon: Users },
      { href: "/roles", label: "Roles & RBAC Matrix", hint: "Live 4×16 workspace permission policies", permission: "roles:read", icon: ShieldCheck },
      { href: "/billing", label: "Billing & Quotas", hint: "Plan tiers, usage meters & invoices", permission: "billing:read", icon: CreditCard },
      { href: "/audit", label: "Audit Trail", hint: "Immutable security & RBAC event ledger", permission: "audit:read", icon: ScrollText },
      { href: "/settings", label: "Settings & API Keys", hint: "Feature rollouts, credentials & SSO policies", permission: "settings:read", icon: Settings },
    ];

    const list: CommandItem[] = navItems.map((nav) => ({
      id: `nav-${nav.href}`,
      group: "Navigation",
      label: nav.label,
      hint: nav.hint,
      icon: nav.icon,
      locked: !can(nav.permission),
      onSelect: () => {
        router.push(nav.href);
        setCommandOpen(false);
      },
    }));

    list.push(
      {
        id: "filter-enterprise",
        group: "Overview Views",
        label: "Filter Overview: Enterprise Tier",
        hint: "Open / scoped to Enterprise accounts & MRR",
        icon: Filter,
        onSelect: () => {
          router.push("/?plan=Enterprise&range=12m");
          setCommandOpen(false);
        },
      },
      {
        id: "filter-at-risk",
        group: "Overview Views",
        label: "Inspect Kestrel Logistics Renewal Risk",
        hint: "Open account triage drawer on Executive Overview",
        icon: Filter,
        onSelect: () => {
          router.push("/?account=acc_04");
          setCommandOpen(false);
        },
      }
    );

    if (canImpersonate) {
      if (isSimulating) {
        list.push({
          id: "sim-revert",
          group: "Super Admin View As",
          label: "Exit View As Mode",
          hint: "Restore your authenticated Super Admin session",
          icon: RotateCcw,
          onSelect: () => {
            setCommandOpen(false);
            revertSimulation();
          },
        });
      }

      for (const p of personas) {
        list.push({
          id: `role-${p.role}`,
          group: "Super Admin View As",
          label: `View As ${p.roleName} (${p.name})`,
          hint:
            user?.id === p.id
              ? "Active session"
              : `${p.permissionCount}/16 entitlements`,
          icon: UserCheck,
          onSelect: () => {
            setCommandOpen(false);
            if (user?.id !== p.id) {
              switchRole({ role: p.role as RoleId });
            }
          },
        });
      }
    }

    list.push(
      {
        id: "action-theme",
        group: "Workspace Actions",
        label: theme === "light" ? "Switch to Dark Theme" : "Switch to Daylight Theme",
        hint: "Toggle NexusAdmin appearance",
        icon: theme === "light" ? Moon : Sun,
        onSelect: () => {
          toggleTheme();
          setCommandOpen(false);
        },
      },
      {
        id: "action-signout",
        group: "Workspace Actions",
        label: "Sign Out & Open Workspace Login",
        hint: "Clear signed session cookie",
        icon: LogOut,
        onSelect: () => {
          setCommandOpen(false);
          signOut();
        },
      }
    );

    return list;
  }, [
    can,
    canImpersonate,
    isSimulating,
    personas,
    revertSimulation,
    router,
    setCommandOpen,
    signOut,
    switchRole,
    theme,
    toggleTheme,
    user?.id,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint?.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  const clampedIndex = Math.min(selectedIndex, Math.max(filtered.length - 1, 0));
  const activeOptionId = filtered[clampedIndex]
    ? `cmd-opt-${filtered[clampedIndex].id}`
    : undefined;

  useEffect(() => {
    if (!activeOptionId) return;
    document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [activeOptionId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setCommandOpen(false);
    } else if (e.key === "Tab") {
      e.preventDefault();
      inputRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filtered[clampedIndex]) {
      e.preventDefault();
      filtered[clampedIndex].onSelect();
    }
  };

  const groups: CommandItem["group"][] = [
    "Navigation",
    "Overview Views",
    "Super Admin View As",
    "Workspace Actions",
  ];

  let flatIndex = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[11vh]"
      onClick={() => setCommandOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="NexusAdmin Command Palette"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Search className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label="Search views, filters, or RBAC commands"
            aria-expanded="true"
            aria-controls="nexus-command-listbox"
            aria-activedescendant={activeOptionId}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to a view, filter tier, or simulate an RBAC role..."
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="rounded border border-line-strong bg-elevated px-2 py-0.5 font-mono text-xs text-ink-secondary">
            ESC
          </kbd>
        </div>

        <div
          id="nexus-command-listbox"
          role="listbox"
          aria-label="Available commands"
          className="max-h-[54vh] overflow-y-auto p-2"
        >
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted">
              No commands match &ldquo;{query}&rdquo;
            </div>
          ) : (
            groups.map((groupName) => {
              const groupItems = filtered.filter((i) => i.group === groupName);
              if (groupItems.length === 0) return null;
              return (
                <div key={groupName} className="mb-2 last:mb-0">
                  <div className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    {groupName}
                  </div>
                  {groupItems.map((item) => {
                    flatIndex += 1;
                    const idx = flatIndex;
                    const active = idx === clampedIndex;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        id={`cmd-opt-${item.id}`}
                        role="option"
                        aria-selected={active}
                        type="button"
                        onClick={item.onSelect}
                        className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left transition-colors duration-150 cursor-pointer ${
                          active
                            ? "bg-brand-soft text-brand-ink"
                            : "text-ink-secondary hover:bg-elevated"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? "text-brand-ink" : "text-ink-muted"
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-ink">
                              {item.label}
                            </div>
                            {item.hint && (
                              <div className="truncate text-xs text-ink-secondary">
                                {item.hint}
                              </div>
                            )}
                          </div>
                        </div>
                        {item.locked && (
                          <span className="inline-flex items-center gap-1 rounded border border-warn-line bg-warn-bg px-2 py-0.5 text-xs font-medium text-warn">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Restricted
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-elevated/60 px-4 py-2 text-xs text-ink-secondary">
          <span>Use ↑↓ and Enter to execute</span>
          <span className="font-mono">NexusAdmin</span>
        </div>
      </div>
    </div>
  );
}
