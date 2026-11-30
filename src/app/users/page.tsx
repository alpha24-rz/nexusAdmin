"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Download,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  RoleBadge,
  SkeletonBlock,
  StatusPill,
} from "@/components/ui/Primitives";
import { canAssignRole, ROLE_ORDER } from "@/lib/rbac";
import { downloadCsv, formatRelativeTime } from "@/lib/utils";
import type { RoleId, TeamUser, UserStatus } from "@/types/nexus";

interface UsersResponse {
  users: TeamUser[];
  summary: {
    total: number;
    active: number;
    invited: number;
    suspended: number;
    mfaAdoptionPct: number;
  };
}

export default function UsersPage() {
  const { user: currentUser, can, toast, roles } = useNexus();
  const [data, setData] = useState<UsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<RoleId>("analyst");
  const [inviteDept, setInviteDept] = useState("Growth");
  const [inviteTitle, setInviteTitle] = useState("");
  const [inviteRegion, setInviteRegion] = useState("North America");
  const [inviting, setInviting] = useState(false);

  const canReadUsers = can("users:read");

  const loadUsers = useCallback(async () => {
    if (!canReadUsers) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (roleFilter !== "all") params.set("role", roleFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);

    const res = await fetch(`/api/users?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, [canReadUsers, query, roleFilter, statusFilter]);

  useEffect(() => {
    if (!currentUser || !canReadUsers) return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (roleFilter !== "all") params.set("role", roleFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);

    fetch(`/api/users?${params.toString()}`, { cache: "no-store" })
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
  }, [canReadUsers, currentUser, query, roleFilter, statusFilter]);

  useEffect(() => {
    if (!inviteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInviteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inviteOpen]);

  if (currentUser && !canReadUsers) {
    return (
      <AccessDeniedCard
        permission="users:read"
        title="Team Directory Restricted"
      />
    );
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: inviteName,
          email: inviteEmail,
          role: inviteRole,
          department: inviteDept,
          title: inviteTitle,
          region: inviteRegion,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Invite failed", description: json.error, variant: "error" });
        return;
      }
      toast({
        title: "Invitation provisioned",
        description: `${json.user.name} (${json.user.email}) added to directory.`,
        variant: "success",
      });
      setInviteOpen(false);
      setInviteName("");
      setInviteEmail("");
      setInviteTitle("");
      await loadUsers();
    } finally {
      setInviting(false);
    }
  };

  const handlePatchUser = async (
    targetId: string,
    payload: { role?: RoleId; status?: UserStatus; mfaEnabled?: boolean }
  ) => {
    setBusyId(targetId);
    try {
      const res = await fetch(`/api/users/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Action denied", description: json.error, variant: "error" });
        return;
      }
      toast({
        title: "Member updated",
        description: `Saved policy update for ${json.user.name}.`,
        variant: "success",
      });
      await loadUsers();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteUser = async (target: TeamUser) => {
    setBusyId(target.id);
    try {
      const res = await fetch(`/api/users/${target.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Delete blocked", description: json.error, variant: "error" });
        return;
      }
      toast({
        title: "Member removed",
        description: `${target.name} was permanently removed and audited.`,
        variant: "warning",
      });
      await loadUsers();
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async () => {
    if (!data) return;
    downloadCsv(
      "nexusadmin-team-directory.csv",
      ["Name", "Email", "Role", "Department", "Title", "Status", "MFA", "Region"],
      data.users.map((u) => [
        u.name,
        u.email,
        u.role,
        u.department,
        u.title,
        u.status,
        u.mfaEnabled ? "Enabled" : "Disabled",
        u.region,
      ])
    );
    await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "users",
        resource: "nexusadmin-team-directory.csv",
        details: `Exported ${data.users.length} member records from directory.`,
      }),
    });
    toast({ title: "Directory exported", description: "Downloaded CSV file.", variant: "success" });
  };

  const canInvite = can("users:invite");
  const canManage = can("users:manage");
  const canDelete = can("users:delete");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Team & User Directory"
        subtitle="Manage seat assignments, RBAC roles, MFA enrollment, and account lifecycle states."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!canInvite}
              onClick={() => setInviteOpen(true)}
              title={canInvite ? "Invite workspace member" : "Requires invite permission"}
            >
              {canInvite ? <Plus className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              Invite Member
            </Button>
          </>
        }
      />

      {/* Ruled Directory Ledger Strip */}
      <Card className="overflow-hidden">
        {data ? (
          <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            <LedgerCell label="Total Members" value={data.summary.total} />
            <LedgerCell label="Active" value={data.summary.active} tone="text-pos" />
            <LedgerCell label="Pending Invites" value={data.summary.invited} tone="text-warn" />
            <LedgerCell label="Suspended" value={data.summary.suspended} tone="text-danger" />
            <LedgerCell
              label="MFA Adoption"
              value={`${data.summary.mfaAdoptionPct}%`}
              tone="text-brand-ink"
            />
          </div>
        ) : (
          <div className="p-4">
            <SkeletonBlock className="h-14 w-full" />
          </div>
        )}
      </Card>

      {/* Search & Directory Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Filter team members"
              placeholder="Filter by name, email, department, or title..."
              className="h-9 w-full rounded-md border border-line-strong bg-canvas pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by role"
              className="h-9 rounded-md border border-line-strong bg-surface px-3 text-xs text-ink"
            >
              <option value="all">All Roles</option>
              {ROLE_ORDER.map((r) => (
                <option key={r} value={r}>
                  {roles?.[r]?.name ?? r}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="h-9 rounded-md border border-line-strong bg-surface px-3 text-xs text-ink"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="invited">Invited</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Workspace member directory and role assignments</caption>
            <thead>
              <tr className="border-b border-line bg-elevated/55 text-xs font-semibold text-ink-secondary">
                <th scope="col" className="px-5 py-3">Member</th>
                <th scope="col" className="px-3 py-3">Role</th>
                <th scope="col" className="px-3 py-3">Department</th>
                <th scope="col" className="px-3 py-3">MFA</th>
                <th scope="col" className="px-3 py-3">Status</th>
                <th scope="col" className="px-3 py-3">Last Active</th>
                <th scope="col" className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-secondary">
                    Loading workspace directory...
                  </td>
                </tr>
              ) : data?.users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-ink-secondary">
                    No members match the selected filters.
                  </td>
                </tr>
              ) : (
                data?.users.map((member) => {
                  const isSelf = currentUser?.id === member.id;
                  const canEditTarget =
                    canManage &&
                    (currentUser?.role === "super_admin" ||
                      member.role !== "super_admin");
                  const canDeleteTarget =
                    canDelete &&
                    !isSelf &&
                    (currentUser?.role === "super_admin" ||
                      member.role !== "super_admin");

                  return (
                    <tr
                      key={member.id}
                      className="hover:bg-elevated/45 transition-colors"
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                            style={{ backgroundColor: member.avatarColor }}
                          >
                            {member.avatarInitials}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-semibold text-ink">
                              <span>{member.name}</span>
                              {isSelf && (
                                <span className="rounded bg-brand-soft px-1.5 py-0.5 text-xs font-semibold text-brand-ink">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-ink-muted">
                              {member.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        {canEditTarget && !isSelf ? (
                          <select
                            disabled={busyId === member.id}
                            value={member.role}
                            aria-label={`Change role for ${member.name}`}
                            onChange={(e) =>
                              handlePatchUser(member.id, {
                                role: e.target.value as RoleId,
                              })
                            }
                            className="h-8 rounded-md border border-line-strong bg-surface px-2 text-xs text-ink"
                          >
                            {ROLE_ORDER.map((r) => (
                              <option
                                key={r}
                                value={r}
                                disabled={
                                  !canAssignRole(currentUser?.role ?? "viewer", r)
                                }
                              >
                                {roles?.[r]?.name ?? r}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <RoleBadge role={member.role} size="xs" />
                        )}
                      </td>

                      <td className="px-3 py-3">
                        <div className="font-medium text-ink">{member.department}</div>
                        <div className="text-xs text-ink-muted">{member.title}</div>
                      </td>

                      <td className="px-3 py-3">
                        <button
                          type="button"
                          disabled={!canEditTarget || busyId === member.id}
                          onClick={() =>
                            handlePatchUser(member.id, {
                              mfaEnabled: !member.mfaEnabled,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium disabled:opacity-65 cursor-pointer disabled:cursor-default"
                          title={canEditTarget ? "Toggle MFA status" : "Read-only"}
                        >
                          {member.mfaEnabled ? (
                            <span className="inline-flex items-center gap-1 text-pos">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Enrolled
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-warn">
                              <ShieldOff className="h-3.5 w-3.5" />
                              Pending
                            </span>
                          )}
                        </button>
                      </td>

                      <td className="px-3 py-3">
                        <StatusPill status={member.status} />
                      </td>

                      <td className="px-3 py-3 font-mono text-xs text-ink-muted tabular-nums">
                        {formatRelativeTime(member.lastActiveAt)}
                      </td>

                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canEditTarget && !isSelf && (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busyId === member.id}
                              onClick={() =>
                                handlePatchUser(member.id, {
                                  status:
                                    member.status === "suspended"
                                      ? "active"
                                      : "suspended",
                                })
                              }
                            >
                              {member.status === "suspended"
                                ? "Reinstate"
                                : "Suspend"}
                            </Button>
                          )}
                          {canDeleteTarget && (
                            <button
                              type="button"
                              disabled={busyId === member.id}
                              onClick={() => handleDeleteUser(member)}
                              aria-label={`Remove ${member.name}`}
                              title="Permanently remove member"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-danger-line bg-danger-bg text-danger hover:opacity-90 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {!canEditTarget && !canDeleteTarget && (
                            <span className="font-mono text-xs text-ink-muted">
                              Read-only
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Invite Modal */}
      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Invite Workspace Member"
          onClick={() => setInviteOpen(false)}
        >
          <Card className="w-full max-w-md p-6">
            <div onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-brand-ink" />
                  <h2 className="text-base font-semibold text-ink">
                    Invite Workspace Member
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  aria-label="Close modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-secondary hover:bg-elevated hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleInvite} className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label htmlFor="inv-name" className="block font-semibold text-ink-secondary">
                    Full Name
                  </label>
                  <input
                    id="inv-name"
                    required
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Jordan Park"
                    className="mt-1 h-9 w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="inv-email" className="block font-semibold text-ink-secondary">
                    Work Email
                  </label>
                  <input
                    id="inv-email"
                    required
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="jordan@nexusadmin.io"
                    className="mt-1 h-9 w-full rounded-md border border-line-strong bg-canvas px-3 text-sm text-ink"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-role" className="block font-semibold text-ink-secondary">
                      RBAC Role
                    </label>
                    <select
                      id="inv-role"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as RoleId)}
                      className="mt-1 h-9 w-full rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink"
                    >
                      {ROLE_ORDER.map((r) => (
                        <option
                          key={r}
                          value={r}
                          disabled={!canAssignRole(currentUser?.role ?? "viewer", r)}
                        >
                          {roles?.[r]?.name ?? r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="inv-dept" className="block font-semibold text-ink-secondary">
                      Department
                    </label>
                    <input
                      id="inv-dept"
                      required
                      value={inviteDept}
                      onChange={(e) => setInviteDept(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-line-strong bg-canvas px-3 text-xs text-ink"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-title" className="block font-semibold text-ink-secondary">
                      Title
                    </label>
                    <input
                      id="inv-title"
                      required
                      value={inviteTitle}
                      onChange={(e) => setInviteTitle(e.target.value)}
                      placeholder="Revenue Analyst"
                      className="mt-1 h-9 w-full rounded-md border border-line-strong bg-canvas px-3 text-xs text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-region" className="block font-semibold text-ink-secondary">
                      Region
                    </label>
                    <select
                      id="inv-region"
                      value={inviteRegion}
                      onChange={(e) => setInviteRegion(e.target.value)}
                      className="mt-1 h-9 w-full rounded-md border border-line-strong bg-surface px-2.5 text-xs text-ink"
                    >
                      <option>North America</option>
                      <option>Europe</option>
                      <option>APAC</option>
                      <option>LATAM</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setInviteOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={inviting}>
                    {inviting ? "Provisioning..." : "Send Invite"}
                  </Button>
                </div>
              </form>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function LedgerCell({
  label,
  value,
  tone = "text-ink",
}: {
  label: string;
  value: string | number;
  tone?: string;
}) {
  return (
    <div className="p-4">
      <div className="text-xs font-medium text-ink-secondary">{label}</div>
      <div className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${tone}`}>
        {value}
      </div>
    </div>
  );
}
