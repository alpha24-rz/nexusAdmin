"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Lock, RefreshCw, Search } from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  RoleBadge,
} from "@/components/ui/Primitives";
import { cn, downloadCsv, formatRelativeTime } from "@/lib/utils";
import type { AuditCategory, AuditLogEntry, AuditSeverity } from "@/types/nexus";

interface AuditResponse {
  logs: AuditLogEntry[];
  counts: {
    total: number;
    critical: number;
    warning: number;
    info: number;
  };
}

const CATEGORIES: { id: "all" | AuditCategory; label: string }[] = [
  { id: "all", label: "All Events" },
  { id: "rbac", label: "RBAC" },
  { id: "users", label: "Users" },
  { id: "security", label: "Security" },
  { id: "billing", label: "Billing" },
  { id: "auth", label: "Auth" },
  { id: "analytics", label: "Analytics" },
];

export default function AuditLogsPage() {
  const { user, can, toast } = useNexus();
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | AuditCategory>("all");
  const [severity, setSeverity] = useState<"all" | AuditSeverity>("all");

  const canReadAudit = can("audit:read");

  const loadLogs = useCallback(async () => {
    if (!canReadAudit) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("category", category);
    if (severity !== "all") params.set("severity", severity);

    const res = await fetch(`/api/audit?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, [canReadAudit, category, query, severity]);

  useEffect(() => {
    if (!user || !canReadAudit) return;
    let cancelled = false;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category !== "all") params.set("category", category);
    if (severity !== "all") params.set("severity", severity);

    fetch(`/api/audit?${params.toString()}`, { cache: "no-store" })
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
  }, [canReadAudit, category, query, severity, user]);

  if (user && !canReadAudit) {
    return (
      <AccessDeniedCard
        permission="audit:read"
        title="Security Audit Trail Restricted"
      />
    );
  }

  const canExport = can("audit:export");

  const handleExport = async () => {
    if (!data) return;
    if (!canExport) {
      toast({
        title: "Audit export restricted",
        description: "Only Super Admins hold the Export Audit Logs entitlement.",
        variant: "warning",
      });
      return;
    }
    downloadCsv(
      "nexusadmin-audit-trail.csv",
      ["Timestamp", "Severity", "Category", "Action", "Actor", "Role", "Resource", "IP", "Details"],
      data.logs.map((l) => [
        l.timestamp,
        l.severity,
        l.category,
        l.action,
        l.actorEmail,
        l.actorRole,
        l.resource,
        l.ipAddress,
        l.details,
      ])
    );
    await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "audit",
        resource: "nexusadmin-audit-trail.csv",
        details: `Exported ${data.logs.length} audit trail records.`,
      }),
    });
    toast({
      title: "Audit log exported",
      description: "Downloaded CSV trail and recorded export event.",
      variant: "success",
    });
    loadLogs();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Security & RBAC Audit Trail"
        subtitle="Immutable ledger capturing role edits, member provisioning, API key lifecycle, and server-blocked 403 attempts."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={loadLogs}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            <Button variant="primary" size="sm" onClick={handleExport}>
              {canExport ? (
                <Download className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              Export Audit CSV
            </Button>
          </>
        }
      />

      {data && (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <div className="text-xs font-medium text-ink-secondary">Total Logged Events</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-ink tabular-nums">
                {data.counts.total}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs font-medium text-ink-secondary">Critical Alerts</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-danger tabular-nums">
                {data.counts.critical}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs font-medium text-ink-secondary">Policy Warnings</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-warn tabular-nums">
                {data.counts.warning}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs font-medium text-ink-secondary">Informational</div>
              <div className="mt-1 font-mono text-2xl font-semibold text-pos tabular-nums">
                {data.counts.info}
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by audit category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={category === cat.id}
                onClick={() => setCategory(cat.id)}
                className={cn(
                  "min-h-8 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  category === cat.id
                    ? "bg-brand text-white"
                    : "bg-elevated text-ink-secondary hover:text-ink"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search audit events"
                placeholder="Search actor, action, resource..."
                className="h-9 w-56 rounded-md border border-line-strong bg-canvas pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted"
              />
            </div>

            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as "all" | AuditSeverity)}
              aria-label="Filter by severity"
              className="h-9 rounded-md border border-line-strong bg-surface px-3 text-xs text-ink"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-line">
          {loading ? (
            <div className="px-5 py-10 text-center text-xs text-ink-secondary">
              Loading audit stream...
            </div>
          ) : data?.logs.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-ink-secondary">
              No audit entries match the current filters.
            </div>
          ) : (
            data?.logs.map((entry) => {
              const sevStyle =
                entry.severity === "critical"
                  ? "border-danger-line bg-danger-bg text-danger"
                  : entry.severity === "warning"
                  ? "border-warn-line bg-warn-bg text-warn"
                  : "border-pos-line bg-pos-bg text-pos";

              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-2 px-5 py-3.5 hover:bg-elevated/40 transition-colors sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded border px-2 py-0.5 font-mono text-xs font-semibold uppercase",
                          sevStyle
                        )}
                      >
                        {entry.severity}
                      </span>
                      <code className="font-mono text-xs font-semibold text-ink">
                        {entry.action}
                      </code>
                      <span className="text-xs text-ink-muted">→</span>
                      <span className="truncate text-xs font-medium text-ink-secondary">
                        {entry.resource}
                      </span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {entry.details}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-ink-muted">
                      <span className="font-semibold text-ink-secondary">
                        {entry.actorName}
                      </span>
                      <span>({entry.actorEmail})</span>
                      <RoleBadge role={entry.actorRole} size="xs" />
                      <span className="font-mono">IP {entry.ipAddress}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-left font-mono text-xs text-ink-muted sm:text-right">
                    <div>{formatRelativeTime(entry.timestamp)}</div>
                    <div>
                      {new Date(entry.timestamp).toLocaleTimeString("en-US", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>
    </div>
  );
}
