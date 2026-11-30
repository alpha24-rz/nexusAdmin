import { NextRequest, NextResponse } from "next/server";
import {
  getMonthlyMetricsFromDb,
  recordAnalyticsExportTx,
} from "@/db/repository";
import { requirePermission } from "@/lib/auth";
import type { PlanTier } from "@/types/nexus";

const RANGE_MONTHS: Record<string, number> = {
  "30d": 2,
  "90d": 3,
  "3m": 3,
  "6m": 6,
  "12m": 12,
};

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const auth = await requirePermission(
    "analytics:export",
    "/api/analytics/export"
  );
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") || "12m";
  const planFilter = searchParams.get("plan") || "all";

  const monthlyMetrics = await getMonthlyMetricsFromDb();
  const months = RANGE_MONTHS[range] ?? 12;
  const rawSeries = monthlyMetrics.slice(-months);
  const validPlans: PlanTier[] = ["Enterprise", "Growth", "Starter"];
  const isPlanFiltered = validPlans.includes(planFilter as PlanTier);

  const rows = rawSeries.map((m) => {
    if (!isPlanFiltered) {
      return [
        m.month,
        "All Tiers",
        m.mrr,
        m.arr,
        m.newMrr,
        m.expansionMrr,
        m.contractionMrr,
        m.churnedMrr,
        m.activeOrgs,
        m.nrr,
        m.churnRate,
      ];
    }
    const tier = planFilter as PlanTier;
    const ratio = m.byPlan[tier].mrr / m.mrr;
    const planMrr = m.byPlan[tier].mrr;
    return [
      m.month,
      tier,
      planMrr,
      planMrr * 12,
      Math.round(m.newMrr * ratio),
      Math.round(m.expansionMrr * ratio),
      Math.round(m.contractionMrr * ratio),
      Math.round(m.churnedMrr * ratio),
      m.byPlan[tier].orgs,
      m.nrr,
      m.churnRate,
    ];
  });

  const headers = [
    "Month",
    "Plan Scope",
    "MRR (USD)",
    "ARR (USD)",
    "New MRR (USD)",
    "Expansion MRR (USD)",
    "Contraction MRR (USD)",
    "Churned MRR (USD)",
    "Active Orgs",
    "NRR (%)",
    "Logo Churn (%)",
  ];

  const csvBody = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ].join("\n");

  const filename = `nexusadmin-analytics-${range}-${planFilter.toLowerCase()}.csv`;

  await recordAnalyticsExportTx(auth.session, filename, rows.length, planFilter);

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
