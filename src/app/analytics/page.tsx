"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Lock, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  SkeletonBlock,
} from "@/components/ui/Primitives";
import { NexusChartTooltip } from "@/components/analytics/ChartTooltip";
import { cn, downloadCsv, formatCurrency, formatNumber } from "@/lib/utils";
import type { ChannelMetric, CohortRow, MonthlyMetric } from "@/types/nexus";

interface AnalyticsPayload {
  kpis: {
    mrr: number;
    arr: number;
    nrr: number;
    churnRate: number;
    cac: number;
    ltv: number;
    ltvCacRatio: number;
  };
  series: MonthlyMetric[];
  cohorts: CohortRow[];
  channels: ChannelMetric[];
}

export default function RevenueAnalyticsPage() {
  const { user, roles, can, toast } = useNexus();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const [newGrowthPct, setNewGrowthPct] = useState(7.8);
  const [expansionPct, setExpansionPct] = useState(3.4);
  const [monthlyChurnPct, setMonthlyChurnPct] = useState(1.4);

  const canForecast = can("revenue:forecast");
  const canReadRevenue = can("revenue:read");

  useEffect(() => {
    if (!user || !canReadRevenue) return;
    let cancelled = false;
    fetch("/api/analytics?range=12m", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadRevenue, user]);

  const forecastSeries = useMemo(() => {
    const baseMrr = data?.kpis.mrr ?? 482900;
    const months = [
      "Dec '26",
      "Jan '27",
      "Feb '27",
      "Mar '27",
      "Apr '27",
      "May '27",
      "Jun '27",
      "Jul '27",
      "Aug '27",
      "Sep '27",
      "Oct '27",
      "Nov '27",
    ];
    let baselineMrr = baseMrr;
    let scenarioMrr = baseMrr;

    return months.map((label) => {
      baselineMrr = Math.round(baselineMrr * 1.045);
      const netRate = (newGrowthPct + expansionPct - monthlyChurnPct) / 100;
      scenarioMrr = Math.round(scenarioMrr * (1 + netRate));
      return {
        label,
        Baseline: baselineMrr * 12,
        Modeled: scenarioMrr * 12,
        ScenarioMrr: scenarioMrr,
      };
    });
  }, [data?.kpis.mrr, expansionPct, monthlyChurnPct, newGrowthPct]);

  const projectedArr12m = forecastSeries[forecastSeries.length - 1]?.Modeled ?? 0;
  const baselineArr12m = forecastSeries[forecastSeries.length - 1]?.Baseline ?? 0;
  const arrDelta = projectedArr12m - baselineArr12m;

  if (user && !canReadRevenue) {
    return (
      <AccessDeniedCard
        permission="revenue:read"
        title="Revenue Intelligence Restricted"
      />
    );
  }

  const handleExportCohorts = async () => {
    if (!data) return;
    if (!can("analytics:export")) {
      const roleName = user ? roles?.[user.role]?.name ?? user.role : "Your role";
      toast({
        title: "Export blocked by workspace policy",
        description: `${roleName} does not have export rights. Ask a Growth Analyst or Admin to download CSV snapshots.`,
        variant: "warning",
      });
      return;
    }
    downloadCsv(
      "nexusadmin-cohorts-and-channels.csv",
      ["Channel", "Signups", "Conversions", "Conv %", "CAC (USD)", "MRR Added (USD)", "ROI"],
      data.channels.map((c) => [
        c.channel,
        c.signups,
        c.conversions,
        c.conversionRate,
        c.cac,
        c.mrrAdded,
        `${c.roiMultiple}x`,
      ])
    );
    await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "analytics",
        resource: "nexusadmin-cohorts-and-channels.csv",
        details: "Exported channel attribution and ROI metrics report.",
      }),
    });
    toast({
      title: "Attribution CSV exported",
      description: "Saved CSV file and recorded audit trail entry.",
      variant: "success",
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Revenue Intelligence & Cohorts"
        subtitle="Logo retention cohorts, acquisition channel unit economics, and 12-month ARR scenario modeling."
        actions={
          <Button variant="secondary" size="sm" onClick={handleExportCohorts}>
            {can("analytics:export") ? (
              <Download className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-warn" />
            )}
            Export Attribution CSV
          </Button>
        }
      />

      {/* Interactive ARR Scenario Forecaster */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-line p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-ink">
                12-Month ARR Scenario Forecaster
              </h2>
              {!canForecast && (
                <span className="inline-flex items-center gap-1 rounded border border-warn-line bg-warn-bg px-2 py-0.5 text-xs font-medium text-warn">
                  <Lock className="h-3 w-3" /> Read-only ({user ? roles?.[user.role]?.name ?? user.role : ""})
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Model how acquisition velocity, seat expansion, and logo churn shift projected Nov 2027 ARR.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div>
              <div className="text-xs text-ink-secondary">Projected Nov &apos;27 ARR</div>
              <div className="font-mono text-xl font-semibold text-ink tabular-nums">
                {formatCurrency(projectedArr12m, true)}
              </div>
            </div>
            <div className="h-9 w-px bg-line hidden sm:block" />
            <div>
              <div className="text-xs text-ink-secondary">vs. Baseline Run-Rate</div>
              <div
                className={cn(
                  "font-mono text-xl font-semibold tabular-nums",
                  arrDelta >= 0 ? "text-pos" : "text-danger"
                )}
              >
                {arrDelta >= 0 ? "+" : ""}
                {formatCurrency(arrDelta, true)}
              </div>
            </div>
            {canForecast && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setNewGrowthPct(7.8);
                  setExpansionPct(3.4);
                  setMonthlyChurnPct(1.4);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 p-5 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" />
              Model Assumptions
            </div>

            <SliderControl
              id="slider-growth"
              label="Monthly New Business Growth"
              value={newGrowthPct}
              min={2}
              max={14}
              step={0.2}
              disabled={!canForecast}
              onChange={setNewGrowthPct}
              accent="text-brand-ink"
            />
            <SliderControl
              id="slider-expansion"
              label="Monthly Expansion MRR Rate"
              value={expansionPct}
              min={0.5}
              max={8}
              step={0.1}
              disabled={!canForecast}
              onChange={setExpansionPct}
              accent="text-pos"
            />
            <SliderControl
              id="slider-churn"
              label="Monthly Gross Logo Churn"
              value={monthlyChurnPct}
              min={0.4}
              max={5}
              step={0.1}
              disabled={!canForecast}
              onChange={setMonthlyChurnPct}
              accent="text-danger"
            />

            <div className="rounded-md border border-line bg-elevated/55 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Implied Net Monthly Growth</span>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {(newGrowthPct + expansionPct - monthlyChurnPct).toFixed(1)}% / mo
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Implied Annualized NRR</span>
                <span className="font-mono font-semibold text-pos tabular-nums">
                  {Math.round(100 + (expansionPct - monthlyChurnPct) * 10)}%
                </span>
              </div>
            </div>
          </div>

          <div className="h-[270px] xl:col-span-8">
            <ResponsiveContainer width="100%" height="100%" debounce={120}>
              <ComposedChart
                data={forecastSeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="forecastPositiveGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-positive)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--chart-positive)" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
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
                  width={68}
                  tickFormatter={(v) => formatCurrency(Number(v), true)}
                />
                <Tooltip
                  content={
                    <NexusChartTooltip formatter={(val) => formatCurrency(val)} />
                  }
                />
                <Area
                  type="monotone"
                  isAnimationActive={false}
                  dataKey="Modeled"
                  name="Modeled ARR"
                  stroke="var(--chart-positive)"
                  strokeWidth={2.2}
                  fill="url(#forecastPositiveGrad)"
                />
                <Line
                  type="monotone"
                  isAnimationActive={false}
                  dataKey="Baseline"
                  name="Baseline ARR"
                  stroke="var(--chart-primary)"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>

      {/* Bottom Grid: Cohort Retention Matrix & Acquisition Channels */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="overflow-hidden xl:col-span-6">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink">
              Monthly Logo Retention Cohorts
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Percentage of organizations retained from Month 0 through Month 5
            </p>
          </div>
          {loading || !data ? (
            <div className="p-5">
              <SkeletonBlock className="h-56 w-full" />
            </div>
          ) : (
            <div className="overflow-x-auto p-4">
              <table className="w-full border-separate border-spacing-1.5 text-xs">
                <caption className="sr-only">Monthly logo retention cohorts M0 through M5</caption>
                <thead>
                  <tr className="text-xs font-semibold text-ink-secondary">
                    <th scope="col" className="px-2 py-1 text-left">Cohort</th>
                    <th scope="col" className="px-2 py-1 text-right">Orgs</th>
                    {["M0", "M1", "M2", "M3", "M4", "M5"].map((m) => (
                      <th key={m} scope="col" className="px-2 py-1 text-center font-mono">
                        {m}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.cohorts.map((row) => (
                    <tr key={row.cohort}>
                      <td className="px-2 py-1.5 font-semibold text-ink whitespace-nowrap">
                        {row.cohort}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono text-ink-secondary tabular-nums">
                        {row.size}
                      </td>
                      {row.retention.map((pct, i) => {
                        if (pct === null) {
                          return (
                            <td
                              key={i}
                              className="rounded bg-elevated/50 px-2 py-2 text-center font-mono text-xs text-ink-muted"
                            >
                              —
                            </td>
                          );
                        }
                        const cellClass =
                          pct >= 96
                            ? "bg-brand text-white"
                            : pct >= 93
                            ? "bg-info-bg text-info border border-info-line"
                            : pct >= 90
                            ? "bg-pos-bg text-pos border border-pos-line"
                            : "bg-elevated text-ink border border-line";
                        return (
                          <td
                            key={i}
                            className={cn(
                              "rounded px-2 py-2 text-center font-mono text-xs font-semibold tabular-nums",
                              cellClass
                            )}
                          >
                            {pct.toFixed(1)}%
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden xl:col-span-6">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink">
              Acquisition Channel Attribution
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Trailing 90-day conversions, blended CAC, and LTV ROI multiple
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Acquisition channel conversion and ROI metrics</caption>
              <thead>
                <tr className="border-b border-line bg-elevated/55 text-xs font-semibold text-ink-secondary">
                  <th scope="col" className="px-5 py-3">Channel</th>
                  <th scope="col" className="px-3 py-3 text-right">Conv %</th>
                  <th scope="col" className="px-3 py-3 text-right">CAC</th>
                  <th scope="col" className="px-3 py-3 text-right">MRR Added</th>
                  <th scope="col" className="px-5 py-3 text-right">ROI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.channels.map((ch) => (
                  <tr key={ch.channel} className="hover:bg-elevated/45 transition-colors">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-ink">{ch.channel}</div>
                      <div className="text-xs text-ink-muted tabular-nums">
                        {formatNumber(ch.conversions)} paid / {formatNumber(ch.signups)} signups
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {ch.conversionRate.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {formatCurrency(ch.cac)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                      {formatCurrency(ch.mrrAdded)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={cn(
                          "inline-flex rounded border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
                          ch.roiMultiple >= 6
                            ? "border-pos-line bg-pos-bg text-pos"
                            : ch.roiMultiple >= 4
                            ? "border-info-line bg-info-bg text-info"
                            : "border-warn-line bg-warn-bg text-warn"
                        )}
                      >
                        {ch.roiMultiple.toFixed(1)}x
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
  accent,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  onChange: (v: number) => void;
  accent: string;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-ink-secondary">
          {label}
        </label>
        <span className={cn("font-mono font-semibold tabular-nums", accent)}>
          {value.toFixed(1)}%
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-elevated accent-brand disabled:cursor-not-allowed disabled:opacity-45"
      />
    </div>
  );
}
