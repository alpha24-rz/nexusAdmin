"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  SegmentedControl,
  StatusPill,
} from "@/components/ui/Primitives";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { ApiKeyRecord, FeatureFlag, SecuritySettings } from "@/types/nexus";

interface SettingsPayload {
  featureFlags: FeatureFlag[];
  apiKeys: ApiKeyRecord[];
  security: SecuritySettings;
}

const KEY_SCOPES = [
  "analytics:read",
  "analytics:export",
  "revenue:read",
  "users:read",
  "audit:read",
];

const TAB_OPTIONS = [
  { id: "flags" as const, label: "Feature Flags" },
  { id: "keys" as const, label: "API Keys" },
  { id: "security" as const, label: "Security Policies" },
];

export default function SettingsPage() {
  const { user, can, toast } = useNexus();
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"flags" | "keys" | "security">("flags");

  const [newKeyName, setNewKeyName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "analytics:read",
    "revenue:read",
  ]);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canReadSettings = can("settings:read");

  useEffect(() => {
    if (!user || !canReadSettings) return;
    let cancelled = false;
    fetch("/api/settings", { cache: "no-store" })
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
  }, [canReadSettings, user]);

  if (user && !canReadSettings) {
    return (
      <AccessDeniedCard
        permission="settings:read"
        title="Workspace Settings & API Keys Restricted"
      />
    );
  }

  const canManage = can("settings:manage");

  const mutateSettings = async (payload: Record<string, unknown>, successMsg: string) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Update blocked", description: json.error, variant: "error" });
        return null;
      }
      setData({
        featureFlags: json.featureFlags,
        apiKeys: json.apiKeys,
        security: json.security,
      });
      toast({ title: successMsg, variant: "success" });
      return json;
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim() || selectedScopes.length === 0) return;
    const json = await mutateSettings(
      {
        type: "create_api_key",
        name: newKeyName.trim(),
        scopes: selectedScopes,
      },
      "Scoped API key issued"
    );
    if (json?.secretToken) {
      setCreatedSecret(json.secretToken);
      setNewKeyName("");
    }
  };

  const copySecret = () => {
    if (!createdSecret) return;
    navigator.clipboard.writeText(createdSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings, Feature Flags & API Keys"
        subtitle="Operate progressive feature rollouts, scoped ingest credentials, and enterprise SSO policies."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!canManage && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-warn-line bg-warn-bg px-3 py-1.5 text-xs font-medium text-warn">
                <Lock className="h-3.5 w-3.5" /> Read-only settings
              </span>
            )}
            <SegmentedControl
              ariaLabel="Settings section"
              value={activeTab}
              options={TAB_OPTIONS}
              onChange={setActiveTab}
            />
          </div>
        }
      />

      {loading || !data ? (
        <Card className="p-8 text-center text-xs text-ink-secondary">
          Loading workspace configuration...
        </Card>
      ) : activeTab === "flags" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.featureFlags.map((flag) => (
            <Card key={flag.id} className="flex flex-col justify-between gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-ink">{flag.name}</h2>
                    <span
                      className={cn(
                        "rounded border px-2 py-0.5 font-mono text-xs uppercase",
                        flag.environment === "production"
                          ? "border-info-line bg-info-bg text-info"
                          : "border-warn-line bg-warn-bg text-warn"
                      )}
                    >
                      {flag.environment}
                    </span>
                  </div>
                  <code className="mt-1 inline-block font-mono text-xs text-ink-muted">
                    {flag.key}
                  </code>
                  <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                    {flag.description}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!canManage || submitting}
                  aria-label={`Toggle ${flag.name}`}
                  aria-pressed={flag.enabled}
                  onClick={() =>
                    mutateSettings(
                      {
                        type: "update_flag",
                        flagId: flag.id,
                        enabled: !flag.enabled,
                      },
                      `${flag.name} ${flag.enabled ? "disabled" : "enabled"}`
                    )
                  }
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                    flag.enabled ? "bg-pos" : "bg-elevated border border-line-strong"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform",
                      flag.enabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </div>

              <div className="border-t border-line pt-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label htmlFor={`flag-rollout-${flag.id}`} className="text-ink-secondary">
                    Tenant Rollout Percentage
                  </label>
                  <span className="font-mono font-semibold text-ink tabular-nums">
                    {flag.rolloutPct}%
                  </span>
                </div>
                <input
                  id={`flag-rollout-${flag.id}`}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!canManage || !flag.enabled || submitting}
                  value={flag.rolloutPct}
                  onChange={(e) =>
                    mutateSettings(
                      {
                        type: "update_flag",
                        flagId: flag.id,
                        rolloutPct: Number(e.target.value),
                      },
                      `Rollout set to ${e.target.value}%`
                    )
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-elevated accent-brand disabled:opacity-40"
                />
                <div className="mt-1.5 text-xs text-ink-muted">
                  Updated {formatRelativeTime(flag.updatedAt)}
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : activeTab === "keys" ? (
        <div className="space-y-4">
          {createdSecret && (
            <Card className="border-pos-line bg-pos-bg p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs font-semibold text-pos">
                    One-Time API Secret Generated — Copy Now
                  </div>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    NexusAdmin will not display this plaintext credential again.
                  </p>
                  <code className="mt-2 block rounded-md border border-line bg-surface px-3 py-2 font-mono text-xs text-ink break-all">
                    {createdSecret}
                  </code>
                </div>
                <Button variant="secondary" size="sm" onClick={copySecret}>
                  {copied ? <Check className="h-3.5 w-3.5 text-pos" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy Secret"}
                </Button>
              </div>
            </Card>
          )}

          {canManage && (
            <Card className="p-5">
              <h2 className="text-base font-semibold text-ink">Issue New Scoped API Key</h2>
              <form
                onSubmit={handleCreateKey}
                className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end"
              >
                <div className="flex-1">
                  <label htmlFor="api-key-label" className="block text-xs font-semibold text-ink-secondary">
                    Credential Label
                  </label>
                  <input
                    id="api-key-label"
                    required
                    minLength={3}
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g. Warehouse Export Worker"
                    className="mt-1 h-9 w-full rounded-md border border-line-strong bg-canvas px-3 text-xs text-ink"
                  />
                </div>
                <div>
                  <div className="text-xs font-semibold text-ink-secondary">Granted Scopes</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {KEY_SCOPES.map((scope) => {
                      const active = selectedScopes.includes(scope);
                      return (
                        <button
                          key={scope}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setSelectedScopes((prev) =>
                              active
                                ? prev.filter((s) => s !== scope)
                                : [...prev, scope]
                            )
                          }
                          className={cn(
                            "min-h-8 rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer",
                            active
                              ? "border-brand bg-brand-soft text-brand-ink font-semibold"
                              : "border-line-strong bg-surface text-ink-secondary hover:text-ink"
                          )}
                        >
                          {scope}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting || selectedScopes.length === 0}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Generate Key
                </Button>
              </form>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Workspace API keys and scopes</caption>
                <thead>
                  <tr className="border-b border-line bg-elevated/55 text-xs font-semibold text-ink-secondary">
                    <th scope="col" className="px-5 py-3">Credential</th>
                    <th scope="col" className="px-3 py-3">Prefix</th>
                    <th scope="col" className="px-3 py-3">Scopes</th>
                    <th scope="col" className="px-3 py-3">Last Used</th>
                    <th scope="col" className="px-3 py-3">Status</th>
                    <th scope="col" className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.apiKeys.map((key) => (
                    <tr key={key.id} className="hover:bg-elevated/45 transition-colors">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-ink">{key.name}</div>
                        <div className="text-xs text-ink-muted">
                          Created by {key.createdBy}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-ink-secondary">
                        {key.prefix}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {key.scopes.map((s) => (
                            <span
                              key={s}
                              className="rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-secondary"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-ink-muted">
                        {key.lastUsedAt ? formatRelativeTime(key.lastUsedAt) : "Never"}
                      </td>
                      <td className="px-3 py-3">
                        <StatusPill status={key.status} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        {key.status === "active" && canManage ? (
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={submitting}
                            onClick={() =>
                              mutateSettings(
                                { type: "revoke_api_key", keyId: key.id },
                                `Revoked ${key.name}`
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Revoke
                          </Button>
                        ) : (
                          <span className="font-mono text-xs text-ink-muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : (
        <Card className="divide-y divide-line">
          <PolicyRow
            title="Enforce SAML 2.0 / OIDC Single Sign-On"
            description="Require workspace members to authenticate through Okta or Microsoft Entra ID."
            checked={data.security.enforceSso}
            disabled={!canManage || submitting}
            onToggle={() =>
              mutateSettings(
                { type: "update_security", enforceSso: !data.security.enforceSso },
                "Updated SSO enforcement policy"
              )
            }
          />
          <PolicyRow
            title="Mandatory Hardware / TOTP MFA for Admins"
            description="Block Org Admin and Super Admin mutations when MFA enrollment is incomplete."
            checked={data.security.requireAdminMfa}
            disabled={!canManage || submitting}
            onToggle={() =>
              mutateSettings(
                {
                  type: "update_security",
                  requireAdminMfa: !data.security.requireAdminMfa,
                },
                "Updated Admin MFA policy"
              )
            }
          />
          <PolicyRow
            title="Corporate IP Allowlist"
            description={`Restrict API and console sessions to approved CIDRs (${data.security.allowedCidrs.join(", ")}).`}
            checked={data.security.ipAllowlistEnabled}
            disabled={!canManage || submitting}
            onToggle={() =>
              mutateSettings(
                {
                  type: "update_security",
                  ipAllowlistEnabled: !data.security.ipAllowlistEnabled,
                },
                "Updated IP Allowlist enforcement"
              )
            }
          />
          <PolicyRow
            title="HMAC-SHA256 Webhook Payload Signing"
            description="Sign every outbound anomaly and audit webhook with rotating workspace secrets."
            checked={data.security.webhookSigningEnabled}
            disabled={!canManage || submitting}
            onToggle={() =>
              mutateSettings(
                {
                  type: "update_security",
                  webhookSigningEnabled: !data.security.webhookSigningEnabled,
                },
                "Updated Webhook signing policy"
              )
            }
          />
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <label htmlFor="session-ttl-select" className="text-sm font-semibold text-ink">
                Idle Session Timeout (TTL)
              </label>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Automatically expire signed RBAC session cookies after inactivity.
              </p>
            </div>
            <select
              id="session-ttl-select"
              disabled={!canManage || submitting}
              value={data.security.sessionTimeoutHours}
              onChange={(e) =>
                mutateSettings(
                  {
                    type: "update_security",
                    sessionTimeoutHours: Number(e.target.value),
                  },
                  `Session timeout set to ${e.target.value}h`
                )
              }
              className="h-9 rounded-md border border-line-strong bg-surface px-3 font-mono text-xs text-ink disabled:opacity-50"
            >
              <option value={8}>8 hours</option>
              <option value={24}>24 hours</option>
              <option value={72}>72 hours</option>
              <option value={168}>7 days</option>
            </select>
          </div>
        </Card>
      )}
    </div>
  );
}

function PolicyRow({
  title,
  description,
  checked,
  disabled,
  onToggle,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 p-5">
      <div>
        <div className="text-sm font-semibold text-ink">{title}</div>
        <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
      </div>
      <button
        type="button"
        disabled={disabled}
        aria-label={title}
        aria-pressed={checked}
        onClick={onToggle}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
          checked ? "bg-brand" : "bg-elevated border border-line-strong"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform",
            checked ? "translate-x-6" : "translate-x-1"
          )}
        />
      </button>
    </div>
  );
}
