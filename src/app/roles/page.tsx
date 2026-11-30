"use client";

import React, { useEffect, useState } from "react";
import { Check, Lock, ShieldAlert, ShieldCheck, UserCheck } from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  RoleBadge,
  SkeletonBlock,
} from "@/components/ui/Primitives";
import type { PermissionMeta } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import type { Permission, RoleDefinition, RoleId } from "@/types/nexus";

interface RolesResponse {
  roles: RoleDefinition[];
  permissions: PermissionMeta[];
  memberCounts: Record<RoleId, number>;
}

export default function RolesMatrixPage() {
  const { user, can, toast, refreshSession, switchRole } = useNexus();
  const [data, setData] = useState<RolesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const canReadRoles = can("roles:read");

  useEffect(() => {
    if (!user || !canReadRoles) return;
    let cancelled = false;
    fetch("/api/roles", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled) {
          if (json) setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadRoles, user]);

  if (user && !canReadRoles) {
    return (
      <AccessDeniedCard
        permission="roles:read"
        title="RBAC Policy Matrix Restricted"
        description="Inspecting and modifying organizational role entitlements requires Inspect RBAC Matrix or Edit RBAC Policies entitlements."
      />
    );
  }

  const canManage = can("roles:manage");

  const handleTogglePermission = async (role: RoleDefinition, perm: Permission) => {
    if (!canManage || role.locked) return;
    const key = `${role.id}:${perm}`;
    setSavingKey(key);

    const hasIt = role.permissions.includes(perm);
    const nextPermissions = hasIt
      ? role.permissions.filter((p) => p !== perm)
      : [...role.permissions, perm];

    try {
      const res = await fetch("/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: role.id, permissions: nextPermissions }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Policy update failed", description: json.error, variant: "error" });
        return;
      }

      setData((prev) =>
        prev
          ? {
            ...prev,
            roles: prev.roles.map((r) => (r.id === role.id ? json.role : r)),
          }
          : prev
      );
      await refreshSession();
      toast({
        title: `${hasIt ? "Revoked" : "Granted"} ${perm}`,
        description: `Updated ${role.name} policy in real time and logged audit entry.`,
        variant: hasIt ? "warning" : "success",
      });
    } finally {
      setSavingKey(null);
    }
  };

  const domains = Array.from(
    new Set(data?.permissions.map((p) => p.domain) ?? [])
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Roles & RBAC Policy Matrix"
        subtitle="Configure live, server-enforced permission policies across all NexusAdmin roles."
        actions={
          !canManage && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-warn-line bg-warn-bg px-3 py-1.5 text-xs font-medium text-warn">
              <Lock className="h-3.5 w-3.5" />
              Read-only policy view · Super Admin required to edit
            </div>
          )
        }
      />

      {/* Ruled Role Summary Strip */}
      <Card className="overflow-hidden">
        {loading || !data ? (
          <div className="p-5">
            <SkeletonBlock className="h-28 w-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {data.roles.map((role) => {
              const isActiveRole = user?.role === role.id;
              return (
                <div
                  key={role.id}
                  className={cn(
                    "flex flex-col justify-between p-4",
                    isActiveRole && "bg-brand-soft/45"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <RoleBadge role={role.id} />
                      <span className="font-mono text-xs font-semibold text-ink-secondary tabular-nums">
                        {role.permissions.length}/{data.permissions.length}
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-ink-secondary">
                      {role.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                    <span className="text-xs text-ink-muted tabular-nums">
                      {data.memberCounts[role.id]} assigned
                    </span>
                    <Button
                      variant={isActiveRole ? "ghost" : "secondary"}
                      size="sm"
                      disabled={isActiveRole}
                      onClick={() => switchRole({ role: role.id as RoleId })}
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      {isActiveRole ? "Active" : "Simulate"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Live Permissions Matrix */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Entitlement Matrix (16 Granular Permissions)
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Changes enforce immediately across Next.js API routes and navigation guards.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5 text-warn" />
              Sensitive privilege
            </span>
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3.5 w-3.5 text-brand-ink" />
              Super Admin lockout protection
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Role permissions matrix across 4 workspace roles</caption>
            <thead>
              <tr className="border-b border-line bg-elevated/55 text-xs font-semibold text-ink-secondary">
                <th scope="col" className="min-w-[260px] px-5 py-3">
                  Permission &amp; Scope
                </th>
                {data?.roles.map((role) => (
                  <th key={role.id} scope="col" className="px-4 py-3 text-center">
                    <div className="flex flex-col items-center gap-0.5">
                      <span className="text-ink">{role.name}</span>
                      {role.locked && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-xs text-brand-ink font-normal">
                          <Lock className="h-3 w-3" /> Locked
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {domains.map((domain) => {
                const perms =
                  data?.permissions.filter((p) => p.domain === domain) ?? [];
                return (
                  <React.Fragment key={domain}>
                    <tr className="bg-elevated/45">
                      <td
                        colSpan={5}
                        className="px-5 py-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary"
                      >
                        {domain}
                      </td>
                    </tr>
                    {perms.map((perm) => (
                      <tr
                        key={perm.id}
                        className="hover:bg-elevated/40 transition-colors"
                      >
                        <td className="px-5 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-ink">{perm.label}</span>
                            <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-secondary">
                              {perm.id}
                            </code>
                            {perm.sensitive && (
                              <ShieldAlert
                                className="h-3.5 w-3.5 text-warn"
                                aria-label="Sensitive privilege"
                              />
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-ink-secondary">
                            {perm.description}
                          </div>
                        </td>
                        {data?.roles.map((role) => {
                          const enabled = role.permissions.includes(perm.id);
                          const isBusy = savingKey === `${role.id}:${perm.id}`;
                          const disabled = !canManage || Boolean(role.locked) || isBusy;

                          return (
                            <td key={role.id} className="px-4 py-3 text-center">
                              <button
                                type="button"
                                disabled={disabled}
                                aria-label={`${enabled ? "Revoke" : "Grant"} ${perm.label} for ${role.name}`}
                                aria-pressed={enabled}
                                onClick={() => handleTogglePermission(role, perm.id)}
                                className={cn(
                                  "mx-auto flex h-8 w-8 items-center justify-center rounded-md border transition-colors",
                                  enabled
                                    ? role.locked
                                      ? "border-info-line bg-info-bg text-info"
                                      : "border-pos-line bg-pos-bg text-pos hover:opacity-85"
                                    : "border-line-strong bg-surface text-transparent hover:border-brand",
                                  disabled
                                    ? "cursor-not-allowed opacity-75"
                                    : "cursor-pointer"
                                )}
                              >
                                {enabled ? (
                                  role.locked ? (
                                    <ShieldCheck className="h-4 w-4" />
                                  ) : (
                                    <Check className="h-4 w-4" />
                                  )
                                ) : null}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
