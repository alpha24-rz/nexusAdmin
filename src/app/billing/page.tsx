"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CreditCard,
  Download,
  Gauge,
  HardDrive,
  Lock,
  Receipt,
  Users,
} from "lucide-react";
import { useNexus } from "@/components/providers/NexusProvider";
import {
  AccessDeniedCard,
  Button,
  Card,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusPill,
} from "@/components/ui/Primitives";
import { cn, downloadCsv, formatCurrency, formatNumber } from "@/lib/utils";
import type { BillingState } from "@/types/nexus";

interface PlanItem {
  id: "starter" | "growth" | "enterprise";
  name: string;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  apiEventsLimit: number;
  seatsLimit: number;
  storageGbLimit: number;
  retentionDays: number;
}

const CYCLE_OPTIONS = [
  { id: "monthly" as const, label: "Monthly" },
  { id: "annual" as const, label: "Annual (-15%)" },
];

export default function BillingPage() {
  const { user, can, toast } = useNexus();
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const canReadBilling = can("billing:read");

  useEffect(() => {
    if (!user || !canReadBilling) return;
    let cancelled = false;
    fetch("/api/billing", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled) {
          if (json) {
            setBilling(json.billing);
            setPlans(json.plans);
          }
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadBilling, user]);

  if (user && !canReadBilling) {
    return (
      <AccessDeniedCard
        permission="billing:read"
        title="Billing & Subscription Restricted"
      />
    );
  }

  const canManage = can("billing:manage");

  const updateSubscription = async (payload: {
    planId?: "starter" | "growth" | "enterprise";
    billingCycle?: "monthly" | "annual";
  }) => {
    setSaving(true);
    try {
      const res = await fetch("/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        toast({ title: "Billing update denied", description: json.error, variant: "error" });
        return;
      }
      setBilling(json.billing);
      setPlans(json.plans);
      toast({
        title: "Subscription updated",
        description: "Updated plan quotas and appended invoice ledger entry.",
        variant: "success",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportInvoices = async () => {
    if (!billing) return;
    downloadCsv(
      "nexusadmin-invoices.csv",
      ["Invoice #", "Date", "Due Date", "Plan", "Period", "Amount (USD)", "Status"],
      billing.invoices.map((inv) => [
        inv.number,
        inv.date,
        inv.dueDate,
        inv.plan,
        inv.period,
        inv.amount,
        inv.status,
      ])
    );
    await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "billing",
        resource: "nexusadmin-invoices.csv",
        details: `Exported ${billing.invoices.length} invoice records.`,
      }),
    });
    toast({ title: "Invoices exported", description: "Downloaded billing CSV.", variant: "success" });
  };

  const activePlan = plans.find((p) => p.id === billing?.currentPlanId);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing, Quotas & Invoices"
        subtitle="Track metered workspace consumption, manage plan tiers, and download receipts."
        actions={
          <>
            {!canManage && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-warn-line bg-warn-bg px-3 py-1.5 text-xs font-medium text-warn">
                <Lock className="h-3.5 w-3.5" /> Read-only billing
              </span>
            )}
            <Button variant="secondary" size="sm" onClick={handleExportInvoices}>
              <Download className="h-3.5 w-3.5" />
              Export Ledger
            </Button>
          </>
        }
      />

      {loading || !billing ? (
        <SkeletonBlock className="h-48 w-full" />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="p-5 lg:col-span-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-ink">
                    {activePlan?.name ?? "Enterprise Scale"}
                  </h2>
                  <p className="mt-1 text-xs text-ink-secondary">
                    Active workspace subscription · Billed {billing.billingCycle} · Next renewal{" "}
                    <span className="font-mono font-semibold text-ink">
                      {billing.nextBillingDate}
                    </span>
                  </p>
                </div>

                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <div className="font-mono text-2xl font-semibold text-ink tabular-nums">
                    {formatCurrency(
                      billing.billingCycle === "annual"
                        ? activePlan?.annualMonthlyPrice ?? 4200
                        : activePlan?.monthlyPrice ?? 4900
                    )}
                    <span className="text-xs font-normal text-ink-muted"> / mo</span>
                  </div>
                  <SegmentedControl
                    ariaLabel="Billing cycle"
                    value={billing.billingCycle}
                    options={CYCLE_OPTIONS}
                    onChange={(cycle) => {
                      if (canManage && !saving) {
                        updateSubscription({ billingCycle: cycle });
                      }
                    }}
                  />
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-line pt-5 sm:grid-cols-3">
                <UsageMeter
                  icon={Gauge}
                  label="API Telemetry Events"
                  used={formatNumber(billing.usage.apiEventsUsed, true)}
                  limit={formatNumber(billing.usage.apiEventsLimit, true)}
                  pct={Math.round(
                    (billing.usage.apiEventsUsed / billing.usage.apiEventsLimit) * 100
                  )}
                />
                <UsageMeter
                  icon={Users}
                  label="Licensed Seats"
                  used={String(billing.usage.seatsUsed)}
                  limit={String(billing.usage.seatsLimit)}
                  pct={Math.round(
                    (billing.usage.seatsUsed / billing.usage.seatsLimit) * 100
                  )}
                />
                <UsageMeter
                  icon={HardDrive}
                  label="Warehouse Storage"
                  used={`${billing.usage.storageGbUsed} GB`}
                  limit={`${billing.usage.storageGbLimit} GB`}
                  pct={Math.round(
                    (billing.usage.storageGbUsed / billing.usage.storageGbLimit) * 100
                  )}
                />
              </div>
            </Card>

            <Card className="flex flex-col justify-between p-5 lg:col-span-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <CreditCard className="h-4 w-4 text-brand-ink" />
                  Payment Method
                </div>
                <div className="mt-4 rounded-md border border-line bg-elevated/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">
                      {billing.cardBrand}
                    </span>
                    <span className="rounded border border-pos-line bg-pos-bg px-2 py-0.5 text-xs font-semibold text-pos">
                      Default
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-sm tracking-widest text-ink">
                    •••• •••• •••• {billing.cardLast4}
                  </div>
                  <div className="mt-2 text-xs text-ink-secondary">
                    Expires 09/2029 · Auto-pay enabled
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-line pt-4 text-xs">
                <div className="text-ink-secondary">Invoices delivered to</div>
                <div className="mt-0.5 font-mono font-medium text-ink">
                  {billing.billingEmail}
                </div>
                <div className="mt-1 text-xs text-ink-muted">
                  Audit log retention window: {billing.usage.retentionDays} days
                </div>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((plan) => {
              const isCurrent = plan.id === billing.currentPlanId;
              const price =
                billing.billingCycle === "annual"
                  ? plan.annualMonthlyPrice
                  : plan.monthlyPrice;
              return (
                <Card
                  key={plan.id}
                  className={cn(
                    "flex flex-col justify-between p-5",
                    isCurrent && "border-brand ring-1 ring-brand/25"
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-semibold text-ink">{plan.name}</h3>
                      {isCurrent && (
                        <span className="rounded border border-info-line bg-info-bg px-2 py-0.5 text-xs font-semibold text-info">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="mt-3 font-mono text-2xl font-semibold text-ink tabular-nums">
                      {formatCurrency(price)}
                      <span className="text-xs font-normal text-ink-muted"> / mo</span>
                    </div>
                    <ul className="mt-4 space-y-2 text-xs text-ink-secondary">
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-pos" />
                        {formatNumber(plan.apiEventsLimit, true)} monthly API events
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-pos" />
                        Up to {plan.seatsLimit} team seats &amp; RBAC roles
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-pos" />
                        {plan.storageGbLimit} GB telemetry warehouse
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-pos" />
                        {plan.retentionDays}-day immutable audit retention
                      </li>
                    </ul>
                  </div>

                  <Button
                    className="mt-5 w-full"
                    size="sm"
                    variant={isCurrent ? "ghost" : "primary"}
                    disabled={isCurrent || !canManage || saving}
                    onClick={() => updateSubscription({ planId: plan.id })}
                  >
                    {isCurrent
                      ? "Active Plan"
                      : canManage
                      ? `Switch to ${plan.name}`
                      : "Super Admin required"}
                  </Button>
                </Card>
              );
            })}
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-ink-muted" />
                <h2 className="text-base font-semibold text-ink">Invoice History</h2>
              </div>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {billing.invoices.length} invoices
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">Workspace invoice ledger</caption>
                <thead>
                  <tr className="border-b border-line bg-elevated/55 text-xs font-semibold text-ink-secondary">
                    <th scope="col" className="px-5 py-3">Invoice</th>
                    <th scope="col" className="px-3 py-3">Plan</th>
                    <th scope="col" className="px-3 py-3">Period</th>
                    <th scope="col" className="px-3 py-3">Issued</th>
                    <th scope="col" className="px-3 py-3 text-right">Amount</th>
                    <th scope="col" className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {billing.invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-elevated/45 transition-colors">
                      <td className="px-5 py-3 font-mono font-semibold text-ink">
                        {inv.number}
                      </td>
                      <td className="px-3 py-3 text-ink-secondary">{inv.plan}</td>
                      <td className="px-3 py-3 text-ink-secondary">{inv.period}</td>
                      <td className="px-3 py-3 font-mono text-ink-muted">{inv.date}</td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                        {formatCurrency(inv.amount)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <StatusPill status={inv.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function UsageMeter({
  icon: Icon,
  label,
  used,
  limit,
  pct,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  used: string;
  limit: string;
  pct: number;
}) {
  const clamped = Math.min(pct, 100);
  const barColor =
    pct >= 85 ? "bg-danger" : pct >= 75 ? "bg-warn" : "bg-brand";

  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 font-medium text-ink-secondary">
          <Icon className="h-3.5 w-3.5 text-ink-muted" />
          {label}
        </span>
        <span className="font-mono text-xs font-semibold text-ink tabular-nums">
          {pct}%
        </span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-elevated">
        <div
          className={cn("h-full rounded-full transition-all", barColor)}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <div className="mt-1.5 font-mono text-xs text-ink-muted tabular-nums">
        {used} / {limit}
      </div>
    </div>
  );
}
