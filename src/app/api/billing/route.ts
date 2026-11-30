import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getBillingSnapshot, updateBillingTx } from "@/db/repository";
import { requirePermission } from "@/lib/auth";

const PLAN_CATALOG = {
  starter: {
    id: "starter",
    name: "Starter Analytics",
    monthlyPrice: 490,
    annualMonthlyPrice: 390,
    apiEventsLimit: 1_000_000,
    seatsLimit: 15,
    storageGbLimit: 50,
    retentionDays: 90,
  },
  growth: {
    id: "growth",
    name: "Growth Intelligence",
    monthlyPrice: 1490,
    annualMonthlyPrice: 1190,
    apiEventsLimit: 5_000_000,
    seatsLimit: 40,
    storageGbLimit: 250,
    retentionDays: 180,
  },
  enterprise: {
    id: "enterprise",
    name: "Enterprise Scale",
    monthlyPrice: 4900,
    annualMonthlyPrice: 4200,
    apiEventsLimit: 10_000_000,
    seatsLimit: 75,
    storageGbLimit: 500,
    retentionDays: 365,
  },
} as const;

const patchBillingSchema = z.object({
  planId: z.enum(["starter", "growth", "enterprise"]).optional(),
  billingCycle: z.enum(["monthly", "annual"]).optional(),
  billingEmail: z.string().email().optional(),
});

export async function GET() {
  const auth = await requirePermission("billing:read", "/api/billing");
  if (!auth.ok) return auth.response;

  const billing = await getBillingSnapshot();
  return NextResponse.json({
    billing,
    plans: Object.values(PLAN_CATALOG),
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requirePermission("billing:manage", "/api/billing");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = patchBillingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid billing payload" },
        { status: 400 }
      );
    }

    const updated = await updateBillingTx(
      parsed.data,
      PLAN_CATALOG,
      auth.session
    );

    return NextResponse.json({
      billing: updated,
      plans: Object.values(PLAN_CATALOG),
    });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
