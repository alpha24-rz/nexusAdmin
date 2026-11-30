"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronRight,
  Download,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  SlideOver,
  StatDelta,
  StatusPill,
} from "@/components/ui/Primitives";
import { NexusChartTooltip } from "@/components/analytics/ChartTooltip";
import {
  cn,
  formatCurrency,
  formatNumber,
  formatPercent,
  formatRelativeTime,
} from "@/lib/utils";
import type {
  EnterpriseAccount,
  MonthlyMetric,
  RegionMetric,
  RoleId,
} from "@/types/nexus";

interface AnalyticsResponse {
  range: string;
  windowLabel: string;
  plan: string;
  tierScoped: boolean;
  kpis: {
    mrr: number;
    arr: number;
    mrrGrowthPct: number;
    periodGrowthPct: number;
    nrr: number;
    nrrDelta: number;
    periodNrrDelta: number;
    activeOrgs: number;
    orgsGrowthPct: number;
    periodOrgsGrowthPct: number;
    activeUsers: number;
    churnRate: number;
    churnDelta: number;
    periodChurnDelta: number;
    arpa: number;
    cac: number;
    ltv: number;
    ltvCacRatio: number;
    paybackMonths: number;
    netNewMrr: number;
    atRiskCount: number;
    atRiskArr: number;
    p95LatencyMs: number;
    apiCallsMillions: number;
  };
  governancePulse: {
    roleId: RoleId;
    roleName: string;
    grantedCount: number;
    totalPermissions: number;
    canReadAudit: boolean;
    auditCount24h: number | null;
    deniedCount: number | null;
    totalAuditEvents: number | null;
    latestAudit: {
      action: string;
      actorName: string;
      actorRole: RoleId;
      resource: string;
      timestamp: string;
      severity: string;
    } | null;
  };
  series: MonthlyMetric[];
  planMix: { plan: string; mrr: number; orgs: number; sharePct: number }[];
  regions: RegionMetric[];
  accounts: EnterpriseAccount[];
}

const RANGE_OPTIONS = [
  { id: "3m" as const, label: "3M" },
  { id: "6m" as const, label: "6M" },
  { id: "12m" as const, label: "12M" },
];

const METRIC_OPTIONS = [
  { id: "mrr" as const, label: "MRR" },
  { id: "activeOrgs" as const, label: "Orgs" },
  { id: "apiCallsMillions" as const, label: "API Events" },
];

export default function OverviewPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          <SkeletonBlock className="h-12 w-72" />
          <SkeletonBlock className="h-28 w-full" />
          <SkeletonBlock className="h-80 w-full" />
        </div>
      }
    >
      <OverviewContent />
    </Suspense>
  );
}

function OverviewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can, user, loading: sessionLoading, toast, refreshSession } = useNexus();

  const initialPlan = searchParams.get("plan") || "all";
  const rawRange = searchParams.get("range") || "12m";
  const initialRange =
    rawRange === "3m" || rawRange === "6m" || rawRange === "12m" ? rawRange : "12m";
  const accountParam = searchParams.get("account");

  const [plan, setPlan] = useState<string>(initialPlan);
  const [range, setRange] = useState<"3m" | "6m" | "12m">(initialRange);
  const [chartMetric, setChartMetric] = useState<"mrr" | "activeOrgs" | "apiCallsMillions">("mrr");
  const [onlyAtRisk, setOnlyAtRisk] = useState(false);
  const [showAllAccounts, setShowAllAccounts] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(accountParam);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [fetching, setFetching] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const canReadAnalytics = can("analytics:read");
  const canExport = !sessionLoading && can("analytics:export");

  // Sync URL query params into state when navigating via Alerts or Command Palette
  const syncedPlan =
    searchParams.get("plan") &&
    ["all", "Enterprise", "Growth", "Starter"].includes(searchParams.get("plan")!)
      ? searchParams.get("plan")!
      : plan;
  const syncedRange =
    searchParams.get("range") &&
    ["3m", "6m", "12m"].includes(searchParams.get("range")!)
      ? (searchParams.get("range") as "3m" | "6m" | "12m")
      : range;

  const updateUrlFilters = useCallback(
    (nextPlan: string, nextRange: "3m" | "6m" | "12m", nextAccount?: string | null) => {
      const params = new URLSearchParams();
      if (nextPlan !== "all") params.set("plan", nextPlan);
      if (nextRange !== "12m") params.set("range", nextRange);
      if (nextAccount) params.set("account", nextAccount);
      const qs = params.toString();
      router.replace(qs ? `/?${qs}` : "/", { scroll: false });
    },
    [router]
  );

  const handlePlanChange = (nextPlan: string) => {
    setPlan(nextPlan);
    updateUrlFilters(nextPlan, syncedRange, selectedAccountId);
  };

  const handleRangeChange = (nextRange: "3m" | "6m" | "12m") => {
    setRange(nextRange);
    updateUrlFilters(syncedPlan, nextRange, selectedAccountId);
  };

  const handleResetFilters = () => {
    setPlan("all");
    setRange("12m");
    setOnlyAtRisk(false);
    updateUrlFilters("all", "12m", selectedAccountId);
  };

  const handleSelectAccount = (id: string | null) => {
    setSelectedAccountId(id);
    updateUrlFilters(syncedPlan, syncedRange, id);
  };

  useEffect(() => {
    if (!user || !canReadAnalytics) return;
    let cancelled = false;
    fetch(
      `/api/analytics?range=${encodeURIComponent(syncedRange)}&plan=${encodeURIComponent(syncedPlan)}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Request failed (${res.status})`);
        }
        return (await res.json()) as AnalyticsResponse;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setFetchError(null);
          setFetching(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFetchError(
            err instanceof Error ? err.message : "Unable to load analytics data."
          );
          setFetching(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [canReadAnalytics, reloadTick, syncedPlan, syncedRange, user]);

  const sortedAccounts = useMemo(() => {
    if (!data) return [];
    const priority: Record<EnterpriseAccount["trend"], number> = {
      at_risk: 0,
      stable: 1,
      expanding: 2,
    };
    const base = [...data.accounts].sort((a, b) => {
      if (priority[a.trend] !== priority[b.trend]) {
        return priority[a.trend] - priority[b.trend];
      }
      return a.healthScore - b.healthScore;
    });
    return onlyAtRisk ? base.filter((a) => a.trend === "at_risk") : base;
  }, [data, onlyAtRisk]);

  const activeAccountId = accountParam ?? selectedAccountId;
  const activeAccount = useMemo(
    () => data?.accounts.find((a) => a.id === activeAccountId) ?? null,
    [activeAccountId, data]
  );

  if (user && !canReadAnalytics) {
    return (
      <AccessDeniedCard
        permission="analytics:read"
        title="Executive Analytics Restricted"
      />
    );
  }

  const handleServerExport = async () => {
    setExporting(true);
    try {
      const res = await fetch(
        `/api/analytics/export?range=${encodeURIComponent(syncedRange)}&plan=${encodeURIComponent(syncedPlan)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast({
          title: "Export blocked by workspace policy",
          description:
            res.status === 403
              ? `${data?.governancePulse.roleName ?? "Your role"} is read-only and cannot export CSV reports. This attempt was logged in the audit trail.`
              : err.error || "Unable to export report.",
          variant: "warning",
        });
        setReloadTick((t) => t + 1);
        await refreshSession();
        return;
      }

      const blob = await res.blob();
      const filename = `nexusadmin-analytics-${syncedRange}-${syncedPlan.toLowerCase()}.csv`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({
        title: "Report exported & audited",
        description: `Downloaded ${filename} and recorded the export event on the server.`,
        variant: "success",
      });
      setReloadTick((t) => t + 1);
    } finally {
      setExporting(false);
    }
  };

  const isFiltered = syncedPlan !== "all" || syncedRange !== "12m";

  const movementData =
    data?.series.map((m) => ({
      label: m.label,
      "New MRR": m.newMrr,
      Expansion: m.expansionMrr,
      Contraction: -m.contractionMrr,
      Churned: -m.churnedMrr,
    })) ?? [];

  return (
    <div className="space-y-5">
      {/* Header — strictly 3 decision groups */}
      <PageHeader
        title="Executive Overview"
        subtitle="Recurring revenue, renewal risk, and RBAC posture — sample demo data."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Group 1: Tier Select */}
            <label className="sr-only" htmlFor="overview-plan-filter">
              Filter by subscription tier
            </label>
            <select
              id="overview-plan-filter"
              value={syncedPlan}
              onChange={(e) => handlePlanChange(e.target.value)}
              className="min-h-9 rounded-sm border border-line-strong bg-surface px-3 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Tiers</option>
              <option value="Enterprise">Enterprise Tier</option>
              <option value="Growth">Growth Tier</option>
              <option value="Starter">Starter Tier</option>
            </select>

            {/* Group 2: Range Segmented Control */}
            <SegmentedControl
              ariaLabel="Time window"
              value={syncedRange}
              options={RANGE_OPTIONS}
              onChange={handleRangeChange}
            />

            {isFiltered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                aria-label="Reset active filters"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}

            {/* Group 3: Server-Verified Export */}
            <Button
              variant={canExport ? "primary" : "secondary"}
              size="sm"
              disabled={exporting}
              onClick={handleServerExport}
              title={
                canExport
                  ? "Download server-audited CSV snapshot"
                  : "Restricted for read-only roles (clicking records a server 403 audit event)"
              }
            >
              {!sessionLoading && !canExport ? (
                <Lock className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          </div>
        }
      />

      {/* Fetch Error Banner with Recovery */}
      {fetchError && (
        <Card className="border-danger-line bg-danger-bg p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-danger">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-semibold">Unable to refresh telemetry: </span>
                <span>{fetchError}</span>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setFetching(true);
                setReloadTick((t) => t + 1);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        </Card>
      )}

      {/* Signature Move: Ruled Audit Provenance & Clearance Band */}
      <Card className="overflow-hidden">
        {!data && fetching ? (
          <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-4 md:divide-x md:divide-y-0">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-4 space-y-2">
                <SkeletonBlock className="h-4 w-28" />
                <SkeletonBlock className="h-8 w-36" />
                <SkeletonBlock className="h-3.5 w-44" />
              </div>
            ))}
          </div>
        ) : data ? (
          <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-x xl:grid-cols-12 xl:divide-y-0">
            {/* Dominant Cell 1: Headline MRR & ARR */}
            <div className="p-4 xl:col-span-4">
              <div className="flex items-center justify-between gap-2 text-xs text-ink-secondary">
                <span className="font-semibold text-ink">
                  Monthly Recurring Revenue
                </span>
                <span className="text-xs text-ink-muted">
                  {syncedRange.toUpperCase()} window
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-3xl font-semibold tracking-tight text-ink tabular-nums">
                  {formatCurrency(data.kpis.mrr)}
                </span>
                <StatDelta
                  value={data.kpis.periodGrowthPct}
                  suffix={`% (${syncedRange.toUpperCase()})`}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary tabular-nums">
                <span>
                  ARR <strong className="font-mono text-ink">{formatCurrency(data.kpis.arr, true)}</strong>
                </span>
                <span>
                  Net new <strong className="font-mono text-pos">+{formatCurrency(data.kpis.netNewMrr, true)}</strong>/mo
                </span>
                <span>
                  <strong className="font-mono text-ink">{formatNumber(data.kpis.activeOrgs)}</strong> orgs
                </span>
              </div>
            </div>

            {/* Cell 2: Retention & Unit Economics */}
            <div className="p-4 xl:col-span-3">
              <div className="text-xs font-semibold text-ink">
                Retention &amp; Unit Economics
              </div>
              <div className="mt-2 grid grid-cols-2 gap-4">
                <div>
                  <div className="font-mono text-xl font-semibold text-ink tabular-nums">
                    {formatPercent(data.kpis.nrr)}
                  </div>
                  <div className="text-xs text-ink-secondary">Net Retention</div>
                </div>
                <div>
                  <div className="font-mono text-xl font-semibold text-ink tabular-nums">
                    {formatPercent(data.kpis.churnRate, 2)}
                  </div>
                  <div className="text-xs text-ink-secondary">Logo Churn</div>
                </div>
              </div>
              <div
                className="mt-2 text-xs text-ink-muted tabular-nums"
                title="ARPA = Average Revenue Per Account; LTV:CAC = Lifetime Value to Customer Acquisition Cost"
              >
                ARPA {formatCurrency(data.kpis.arpa)} · LTV:CAC {data.kpis.ltvCacRatio}x · {data.kpis.paybackMonths}m payback
              </div>
            </div>

            {/* Cell 3: At-Risk Renewal Exposure */}
            <div className="p-4 xl:col-span-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1 font-semibold text-ink">
                  {data.kpis.atRiskCount > 0 && (
                    <AlertTriangle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                  )}
                  At-Risk ARR
                </span>
                {data.kpis.atRiskCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyAtRisk((v) => !v)}
                    className="font-semibold text-brand-ink hover:underline cursor-pointer"
                  >
                    {onlyAtRisk ? "Show all" : "Isolate"}
                  </button>
                )}
              </div>
              <div
                className={cn(
                  "mt-2 font-mono text-2xl font-semibold tabular-nums",
                  data.kpis.atRiskCount > 0 ? "text-danger" : "text-pos"
                )}
              >
                {formatCurrency(data.kpis.atRiskArr, true)}
              </div>
              <div className="mt-2 text-xs text-ink-secondary tabular-nums">
                {data.kpis.atRiskCount} flagged (&lt;70 health)
              </div>
            </div>

            {/* Cell 4: Live RBAC Clearance & Audit Posture */}
            <div className="p-4 xl:col-span-3 bg-elevated/40">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <ShieldCheck className="h-3.5 w-3.5 text-brand-ink" aria-hidden="true" />
                  RBAC &amp; Audit Posture
                </span>
                <span className="font-mono text-xs font-semibold text-brand-ink tabular-nums">
                  {data.governancePulse.grantedCount}/{data.governancePulse.totalPermissions}
                </span>
              </div>
              <div className="mt-2 text-xs text-ink-secondary">
                <strong className="text-ink">{data.governancePulse.roleName}</strong>
                {data.governancePulse.canReadAudit && data.governancePulse.auditCount24h !== null && (
                  <span>
                    {" · "}
                    <strong className="font-mono text-ink tabular-nums">
                      {data.governancePulse.auditCount24h}
                    </strong>{" "}
                    {data.governancePulse.auditCount24h === 1 ? "event" : "events"} (24h)
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                {data.governancePulse.canReadAudit && data.governancePulse.deniedCount !== null ? (
                  <>
                    <span className="truncate text-ink-secondary tabular-nums">
                      <strong className="font-mono text-warn">
                        {data.governancePulse.deniedCount}
                      </strong>{" "}
                      blocked {data.governancePulse.deniedCount === 1 ? "403" : "403s"}
                    </span>
                    <Link
                      href="/audit"
                      className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand-ink hover:underline"
                    >
                      Audit Log
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </>
                ) : (
                  <span className="text-ink-muted">
                    Read-only scope · Exports enforced server-side
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Card>

      {/* Primary Operational Split: 8 / 4 */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 8 Cols: MRR Trajectory */}
        <Card className="flex flex-col justify-between overflow-hidden xl:col-span-8">
          <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-ink text-balance">
                {chartMetric === "mrr"
                  ? "MRR Trajectory"
                  : chartMetric === "activeOrgs"
                  ? "Paying Workspaces Growth"
                  : "Metered API Throughput (Millions)"}
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary text-pretty">
                {data?.tierScoped
                  ? `Scoped to ${syncedPlan} tier · ${data.windowLabel}`
                  : `All tiers consolidated · ${data?.windowLabel ?? "12-Month Window"}`}
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Primary chart metric"
              value={chartMetric}
              options={METRIC_OPTIONS}
              onChange={setChartMetric}
            />
          </div>

          <div className="px-5 py-4">
            <div
              className="h-[290px] w-full"
              role="img"
              aria-label={
                data
                  ? `${chartMetric === "mrr" ? "MRR" : chartMetric === "activeOrgs" ? "Active Orgs" : "API Events"} trajectory across ${data.windowLabel}: ${data.series[0]?.label} ${data.series[0]?.[chartMetric]} to ${data.series[data.series.length - 1]?.label} ${data.series[data.series.length - 1]?.[chartMetric]}`
                  : "Loading trajectory chart"
              }
            >
              {data ? (
                <ResponsiveContainer width="100%" height="100%" debounce={120}>
                  <AreaChart
                    data={data.series}
                    margin={{ top: 18, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="blueLineArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--chart-primary)" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="var(--chart-primary)" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      padding={{ left: 14, right: 8 }}
                      tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      tickFormatter={(v) =>
                        chartMetric === "mrr"
                          ? formatCurrency(Number(v), true)
                          : chartMetric === "apiCallsMillions"
                          ? `${v}M`
                          : formatNumber(Number(v), true)
                      }
                    />
                    <Tooltip
                      content={
                        <NexusChartTooltip
                          formatter={(val) =>
                            chartMetric === "mrr"
                              ? formatCurrency(val)
                              : chartMetric === "apiCallsMillions"
                              ? `${val.toFixed(2)}M events`
                              : `${formatNumber(val)} orgs`
                          }
                        />
                      }
                    />
                    {data.series.some((pt) => pt.label === "Aug") && (
                      <>
                        <ReferenceLine
                          x="Aug"
                          stroke="var(--chart-positive)"
                          strokeDasharray="3 3"
                          label={{
                            value: "Expansion surge",
                            position: "top",
                            fill: "var(--status-positive)",
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                        />
                        <ReferenceDot
                          x="Aug"
                          y={data.series.find((pt) => pt.label === "Aug")?.[chartMetric]}
                          r={4}
                          fill="var(--chart-positive)"
                          stroke="var(--bg-surface)"
                          strokeWidth={2}
                        />
                      </>
                    )}
                    <Area
                      type="monotone"
                      isAnimationActive={false}
                      dataKey={chartMetric}
                      name={
                        chartMetric === "mrr"
                          ? "MRR"
                          : chartMetric === "activeOrgs"
                          ? "Active Orgs"
                          : "API Events"
                      }
                      stroke="var(--chart-primary)"
                      strokeWidth={2.2}
                      fill="url(#blueLineArea)"
                      activeDot={{
                        r: 5,
                        fill: "var(--chart-primary)",
                        stroke: "var(--bg-surface)",
                        strokeWidth: 2,
                      }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <SkeletonBlock className="h-full w-full" />
              )}
            </div>
          </div>

          {/* Provenance Footer Stamp */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-elevated/45 px-5 py-2.5 text-xs text-ink-secondary">
            <span>
              Scope: <strong className="text-ink">{syncedPlan === "all" ? "All Tiers" : syncedPlan}</strong> ·{" "}
              <span className="font-mono">{syncedRange.toUpperCase()}</span>
            </span>
            <span>Demo telemetry · Verified via <code className="font-mono text-ink">/api/analytics</code></span>
          </div>
        </Card>

        {/* Right 4 Cols: Actionable Renewal Health Queue */}
        <Card className="flex flex-col justify-between overflow-hidden xl:col-span-4">
          <div className="border-b border-line px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-ink text-balance">Renewal Health Queue</h2>
              <button
                type="button"
                aria-pressed={onlyAtRisk}
                onClick={() => setOnlyAtRisk((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xs border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                  onlyAtRisk
                    ? "border-danger-line bg-danger-bg text-danger"
                    : data?.kpis.atRiskCount
                    ? "border-warn-line bg-warn-bg text-warn hover:opacity-90"
                    : "border-pos-line bg-pos-bg text-pos"
                )}
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {data?.kpis.atRiskCount ?? 0} At Risk
              </button>
            </div>
            <p className="mt-0.5 text-xs text-ink-secondary text-pretty">
              Sorted by risk — select an account to triage
            </p>
          </div>

          <div className="flex-1 divide-y divide-line">
            {!data ? (
              <div className="space-y-3 p-4">
                <SkeletonBlock className="h-14 w-full" />
                <SkeletonBlock className="h-14 w-full" />
                <SkeletonBlock className="h-14 w-full" />
              </div>
            ) : sortedAccounts.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-ink">
                  No accounts match this filter
                </p>
                <p className="mt-1 text-xs text-ink-secondary">
                  {syncedPlan === "Starter"
                    ? "Starter tier accounts are tracked in aggregate cohorts rather than the enterprise renewal watchlist."
                    : "No accounts are currently flagged at risk in this tier."}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  {onlyAtRisk && (
                    <Button variant="secondary" size="sm" onClick={() => setOnlyAtRisk(false)}>
                      Show All Statuses
                    </Button>
                  )}
                  {syncedPlan !== "all" && (
                    <Button variant="primary" size="sm" onClick={handleResetFilters}>
                      View All Tiers
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              (showAllAccounts ? sortedAccounts : sortedAccounts.slice(0, 3)).map((acc) => {
                const seatPct = Math.round((acc.seatsUsed / acc.seatsTotal) * 100);
                const healthColor =
                  acc.trend === "expanding"
                    ? "bg-pos"
                    : acc.trend === "stable"
                    ? "bg-brand"
                    : "bg-danger";
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleSelectAccount(acc.id)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-elevated/60 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-ink">
                          {acc.company}
                        </span>
                        <StatusPill status={acc.trend} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-secondary tabular-nums">
                        <span>{acc.owner}</span>
                        <span>·</span>
                        <span>Renews {acc.renewalDate}</span>
                        <span>·</span>
                        <span className="font-mono">{seatPct}% seats</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-[1px] bg-elevated">
                          <div
                            className={cn("h-full", healthColor)}
                            style={{ width: `${acc.healthScore}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                          {acc.healthScore}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-ink tabular-nums">
                        {formatCurrency(acc.mrr)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-line bg-elevated/45 px-5 py-2.5 text-xs text-ink-secondary">
            <span>Thresholds: &lt;70 Risk · ≥85 Healthy</span>
            {sortedAccounts.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllAccounts((v) => !v)}
                className="shrink-0 font-semibold text-brand-ink hover:underline cursor-pointer"
              >
                {showAllAccounts ? "Show top 3" : `All ${sortedAccounts.length} accounts`}
              </button>
            )}
          </div>
        </Card>
      </div>

      {/* Secondary Row: MRR Movement Decomposition & Tier / Regional Breakdown */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left 7 Cols: MRR Movements with FULL 4-series legend */}
        <Card className="p-5 xl:col-span-7">
          <div className="mb-4 space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-semibold text-ink">
                MRR Movement Decomposition
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary shrink-0">
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--chart-primary)" }} />
                  New
                </span>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--chart-positive)" }} />
                  Expansion
                </span>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--chart-warning)" }} />
                  Contraction
                </span>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: "var(--chart-danger)" }} />
                  Churned
                </span>
              </div>
            </div>
            <p className="text-xs text-ink-secondary text-pretty">
              New &amp; expansion MRR versus contraction &amp; churn
            </p>
          </div>

          <div
            className="h-[260px] w-full"
            role="img"
            aria-label={
              data
                ? `MRR movement stacked bar chart for ${data.windowLabel}. Latest month: New ${formatCurrency(data.series[data.series.length - 1]?.newMrr ?? 0)}, Expansion ${formatCurrency(data.series[data.series.length - 1]?.expansionMrr ?? 0)}, Contraction -${formatCurrency(data.series[data.series.length - 1]?.contractionMrr ?? 0)}, Churned -${formatCurrency(data.series[data.series.length - 1]?.churnedMrr ?? 0)}.`
                : "Loading MRR movement chart"
            }
          >
            {data ? (
              <ResponsiveContainer width="100%" height="100%" debounce={120}>
                <BarChart
                  data={movementData}
                  stackOffset="sign"
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                    tickFormatter={(v) => formatCurrency(Number(v), true)}
                  />
                  <Tooltip
                    content={
                      <NexusChartTooltip formatter={(val) => formatCurrency(val)} />
                    }
                  />
                  <Bar isAnimationActive={false} dataKey="New MRR" stackId="a" fill="var(--chart-primary)" radius={[2, 2, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="Expansion" stackId="a" fill="var(--chart-positive)" radius={[2, 2, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="Contraction" stackId="a" fill="var(--chart-warning)" />
                  <Bar isAnimationActive={false} dataKey="Churned" stackId="a" fill="var(--chart-danger)" radius={[0, 0, 2, 2]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <SkeletonBlock className="h-full w-full" />
            )}
          </div>
        </Card>

        {/* Right 5 Cols: Tier Mix & Regional Distribution */}
        <Card className="flex flex-col justify-between p-5 xl:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-ink text-balance">
                  Tier &amp; Regional MRR
                </h2>
                <p className="mt-0.5 text-xs text-ink-secondary text-pretty">
                  Select any tier to scope the Overview
                </p>
              </div>
              <Link
                href="/analytics"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-brand-ink hover:underline"
              >
                Cohorts &amp; Forecast
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 space-y-2.5">
              {data?.planMix.map((tier, idx) => {
                const isSelected = syncedPlan === tier.plan;
                const barColors = [
                  "var(--chart-primary)",
                  "var(--chart-positive)",
                  "var(--chart-warning)",
                ];
                return (
                  <button
                    key={tier.plan}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() =>
                      handlePlanChange(isSelected ? "all" : tier.plan)
                    }
                    className={cn(
                      "block w-full rounded-sm border p-2.5 text-left transition-colors cursor-pointer",
                      isSelected
                        ? "border-brand bg-brand-soft/60"
                        : "border-transparent hover:border-line hover:bg-elevated/50"
                    )}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-ink">{tier.plan}</span>
                      <span className="font-mono text-ink tabular-nums">
                        {formatCurrency(tier.mrr)}{" "}
                        <span className="text-ink-muted">({tier.sharePct}%)</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[1px] bg-elevated">
                      <div
                        className="h-full"
                        style={{
                          width: `${tier.sharePct}%`,
                          backgroundColor: barColors[idx % barColors.length],
                        }}
                      />
                    </div>
                    <div className="mt-1 text-xs text-ink-muted tabular-nums">
                      {formatNumber(tier.orgs)} paying orgs
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-line pt-4">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink">
                Regional MRR{" "}
                {data?.tierScoped ? `(${syncedPlan})` : "(All Tiers)"}
              </span>
              <span className="text-ink-muted">YoY velocity</span>
            </div>
            <div className="space-y-1.5">
              {data?.regions.map((r) => (
                <div
                  key={r.code}
                  className="flex items-center justify-between rounded-md bg-elevated/55 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-11 font-mono font-semibold text-ink-muted">
                      {r.code}
                    </span>
                    <span className="font-medium text-ink">{r.region}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono tabular-nums">
                    <span className="font-semibold text-ink">
                      {formatCurrency(r.mrr, true)}
                    </span>
                    <span className="font-semibold text-pos">
                      +{r.growthPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Actionable Renewal Account Detail Slide-Over */}
      <SlideOver
        open={Boolean(activeAccount)}
        onClose={() => handleSelectAccount(null)}
        title={activeAccount?.company ?? "Account Detail"}
        subtitle={
          activeAccount
            ? `${activeAccount.industry} · ${activeAccount.plan} Tier`
            : undefined
        }
      >
        {activeAccount && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center justify-between rounded-md border border-line bg-elevated/50 p-3.5">
              <div>
                <div className="text-ink-secondary">Renewal Status</div>
                <div className="mt-1">
                  <StatusPill status={activeAccount.trend} />
                </div>
              </div>
              <div className="text-right">
                <div className="text-ink-secondary">Contract MRR</div>
                <div className="mt-0.5 font-mono text-lg font-semibold text-ink tabular-nums">
                  {formatCurrency(activeAccount.mrr)}
                </div>
              </div>
            </div>

            <dl className="divide-y divide-line rounded-md border border-line">
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-ink-secondary">Annualized Value (ARR)</dt>
                <dd className="font-mono font-semibold text-ink tabular-nums">
                  {formatCurrency(activeAccount.mrr * 12)}
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-ink-secondary">Account Owner</dt>
                <dd className="font-semibold text-ink">{activeAccount.owner}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-ink-secondary">Renewal Date</dt>
                <dd className="font-mono font-semibold text-ink">
                  {activeAccount.renewalDate}
                </dd>
              </div>
              <div className="flex justify-between px-3.5 py-2.5">
                <dt className="text-ink-secondary">Health Score</dt>
                <dd
                  className={cn(
                    "font-mono font-semibold tabular-nums",
                    activeAccount.healthScore < 70
                      ? "text-danger"
                      : activeAccount.healthScore < 85
                      ? "text-warn"
                      : "text-pos"
                  )}
                >
                  {activeAccount.healthScore} / 100
                </dd>
              </div>
            </dl>

            <div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">Seat Utilization</span>
                <span className="font-mono text-ink-secondary tabular-nums">
                  {activeAccount.seatsUsed} / {activeAccount.seatsTotal} seats (
                  {Math.round((activeAccount.seatsUsed / activeAccount.seatsTotal) * 100)}%)
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-[1px] bg-elevated">
                <div
                  className={cn(
                    "h-full",
                    activeAccount.seatsUsed / activeAccount.seatsTotal < 0.6
                      ? "bg-danger"
                      : "bg-pos"
                  )}
                  style={{
                    width: `${Math.round(
                      (activeAccount.seatsUsed / activeAccount.seatsTotal) * 100
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 leading-relaxed text-ink-secondary">
                {activeAccount.trend === "at_risk"
                  ? "Under-utilized seats ahead of renewal signal contraction risk. Coordinate executive outreach with the account owner before renewal lock."
                  : activeAccount.trend === "expanding"
                  ? "High seat saturation indicates near-term upsell opportunity for additional enterprise seats."
                  : "Utilization and account health are tracking within normal target thresholds."}
              </p>
            </div>

            {data?.governancePulse.latestAudit && (
              <div className="rounded-md border border-line bg-elevated/45 p-3 text-xs text-ink-secondary">
                <div className="font-semibold text-ink">Governance Provenance</div>
                <div className="mt-1">
                  Latest workspace event:{" "}
                  <code className="font-mono text-ink">
                    {data.governancePulse.latestAudit.action}
                  </code>{" "}
                  ({formatRelativeTime(data.governancePulse.latestAudit.timestamp)})
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                href="/analytics"
                className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-brand px-3.5 text-xs font-medium text-white hover:bg-brand-hover"
              >
                Model ARR Scenario
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectAccount(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
