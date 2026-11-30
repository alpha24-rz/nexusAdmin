import { NextRequest, NextResponse } from "next/server";
import { getAnalyticsDataset } from "@/db/repository";
import { requirePermission } from "@/lib/auth";
import { ALL_PERMISSIONS, hasPermission } from "@/lib/rbac";
import type { PlanTier } from "@/types/nexus";

const RANGE_CONFIG: Record<string, { months: number; label: string }> = {
  "30d": { months: 2, label: "2-Month Window" },
  "90d": { months: 3, label: "3-Month Window" },
  "3m": { months: 3, label: "3-Month Window" },
  "6m": { months: 6, label: "6-Month Window" },
  "12m": { months: 12, label: "12-Month Window" },
};

export async function GET(request: NextRequest) {
  const auth = await requirePermission("analytics:read", "/api/analytics");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") || "12m";
  const planFilter = searchParams.get("plan") || "all";

  const dataset = await getAnalyticsDataset();
  const rangeMeta = RANGE_CONFIG[range] ?? RANGE_CONFIG["12m"];
  const rawSeries = dataset.monthlyMetrics.slice(-rangeMeta.months);

  const validPlans: PlanTier[] = ["Enterprise", "Growth", "Starter"];
  const isPlanFiltered = validPlans.includes(planFilter as PlanTier);

  const series = rawSeries.map((m) => {
    if (!isPlanFiltered) {
      return m;
    }
    const tier = planFilter as PlanTier;
    const ratio = m.byPlan[tier].mrr / m.mrr;
    const planMrr = m.byPlan[tier].mrr;
    const planOrgs = m.byPlan[tier].orgs;
    return {
      ...m,
      mrr: planMrr,
      arr: planMrr * 12,
      newMrr: Math.round(m.newMrr * ratio),
      expansionMrr: Math.round(m.expansionMrr * ratio),
      contractionMrr: Math.round(m.contractionMrr * ratio),
      churnedMrr: Math.round(m.churnedMrr * ratio),
      activeOrgs: planOrgs,
      activeUsers: Math.round(m.activeUsers * ratio),
      arpa: Math.round(planMrr / Math.max(planOrgs, 1)),
      apiCallsMillions: Number((m.apiCallsMillions * ratio).toFixed(2)),
    };
  });

  const latest = series[series.length - 1];
  const prev = series[Math.max(0, series.length - 2)];
  const first = series[0];

  const mrrGrowthPct =
    prev.mrr > 0
      ? Number((((latest.mrr - prev.mrr) / prev.mrr) * 100).toFixed(1))
      : 0;
  const periodGrowthPct =
    first.mrr > 0
      ? Number((((latest.mrr - first.mrr) / first.mrr) * 100).toFixed(1))
      : 0;
  const orgsGrowthPct =
    prev.activeOrgs > 0
      ? Number(
          (((latest.activeOrgs - prev.activeOrgs) / prev.activeOrgs) * 100).toFixed(1)
        )
      : 0;
  const periodOrgsGrowthPct =
    first.activeOrgs > 0
      ? Number(
          (((latest.activeOrgs - first.activeOrgs) / first.activeOrgs) * 100).toFixed(1)
        )
      : 0;
  const churnDelta = Number((latest.churnRate - prev.churnRate).toFixed(2));
  const periodChurnDelta = Number((latest.churnRate - first.churnRate).toFixed(2));
  const nrrDelta = Number((latest.nrr - prev.nrr).toFixed(1));
  const periodNrrDelta = Number((latest.nrr - first.nrr).toFixed(1));
  const ltv = Math.round((latest.arpa * 0.84) / (latest.churnRate / 100));
  const ltvCacRatio = Number((ltv / latest.cac).toFixed(1));
  const paybackMonths = Number((latest.cac / (latest.arpa * 0.84)).toFixed(1));

  const latestRaw = dataset.monthlyMetrics[dataset.monthlyMetrics.length - 1];
  const planShareRatio = isPlanFiltered
    ? latestRaw.byPlan[planFilter as PlanTier].mrr / latestRaw.mrr
    : 1;

  const planMix = validPlans.map((tier) => ({
    plan: tier,
    mrr: latestRaw.byPlan[tier].mrr,
    orgs: latestRaw.byPlan[tier].orgs,
    sharePct: Number(
      ((latestRaw.byPlan[tier].mrr / latestRaw.mrr) * 100).toFixed(1)
    ),
  }));

  const regions = dataset.regions.map((r) =>
    isPlanFiltered
      ? {
          ...r,
          mrr: Math.round(r.mrr * planShareRatio),
          orgs: Math.max(1, Math.round(r.orgs * planShareRatio)),
        }
      : r
  );

  const filteredAccounts = isPlanFiltered
    ? dataset.accounts.filter((a) => a.plan === planFilter)
    : dataset.accounts;

  const atRiskAccounts = filteredAccounts.filter((a) => a.trend === "at_risk");
  const atRiskArr = atRiskAccounts.reduce((acc, item) => acc + item.mrr * 12, 0);

  const canReadAudit = hasPermission(auth.session.permissions, "audit:read");
  const latestAudit = canReadAudit ? dataset.auditSummary.latestAudit : null;

  return NextResponse.json({
    range,
    windowLabel: rangeMeta.label,
    plan: planFilter,
    tierScoped: isPlanFiltered,
    kpis: {
      mrr: latest.mrr,
      arr: latest.arr,
      mrrGrowthPct,
      periodGrowthPct,
      nrr: latest.nrr,
      nrrDelta,
      periodNrrDelta,
      activeOrgs: latest.activeOrgs,
      orgsGrowthPct,
      periodOrgsGrowthPct,
      activeUsers: latest.activeUsers,
      churnRate: latest.churnRate,
      churnDelta,
      periodChurnDelta,
      arpa: latest.arpa,
      cac: latest.cac,
      ltv,
      ltvCacRatio,
      paybackMonths,
      netNewMrr:
        latest.newMrr +
        latest.expansionMrr -
        latest.contractionMrr -
        latest.churnedMrr,
      atRiskCount: atRiskAccounts.length,
      atRiskArr,
      p95LatencyMs: latest.p95LatencyMs,
      apiCallsMillions: latest.apiCallsMillions,
    },
    governancePulse: {
      roleId: auth.session.role,
      roleName: dataset.roles[auth.session.role]?.name ?? auth.session.role,
      grantedCount: auth.session.permissions.length,
      totalPermissions: ALL_PERMISSIONS.length,
      canReadAudit,
      auditCount24h: canReadAudit ? dataset.auditSummary.auditCount24h : null,
      deniedCount: canReadAudit ? dataset.auditSummary.deniedCount : null,
      totalAuditEvents: canReadAudit
        ? dataset.auditSummary.totalAuditEvents
        : null,
      latestAudit: latestAudit
        ? {
            action: latestAudit.action,
            actorName: latestAudit.actorName,
            actorRole: latestAudit.actorRole,
            resource: latestAudit.resource,
            timestamp: latestAudit.timestamp,
            severity: latestAudit.severity,
          }
        : null,
    },
    series,
    planMix,
    cohorts: dataset.cohorts,
    channels: dataset.channels,
    regions,
    accounts: filteredAccounts,
  });
}
