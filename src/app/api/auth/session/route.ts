import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  findUserById,
  findUserCredentialsByEmail,
  getAlertSourceData,
  getRolesMap,
  recordSignInTx,
  recordSignOutTx,
} from "@/db/repository";
import {
  buildSessionUser,
  clearSessionCookie,
  getCurrentSession,
  getDemoPersonas,
  isDemoPersonaLoginEnabled,
  setSessionCookie,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { hasPermission } from "@/lib/rbac";
import type { SessionUser } from "@/types/nexus";

const loginSchema = z.object({
  email: z.string().email().optional(),
  userId: z.string().min(1).optional(),
  password: z.string().optional(),
});

async function buildLiveAlerts(session: SessionUser | null) {
  if (!session) return [];
  const { atRiskAccounts, billingUsage, lastDenied } = await getAlertSourceData();
  const alerts: {
    id: string;
    title: string;
    detail: string;
    severity: "danger" | "warning" | "info";
    href: string;
    accountId?: string;
    meta: string;
  }[] = [];

  if (hasPermission(session.permissions, "analytics:read")) {
    for (const acc of atRiskAccounts) {
      const seatPct = Math.round((acc.seatsUsed / acc.seatsTotal) * 100);
      alerts.push({
        id: `risk_${acc.id}`,
        title: `${acc.company} health score at ${acc.healthScore}`,
        detail: `Seat utilization ${seatPct}% (${acc.seatsUsed}/${acc.seatsTotal}) · Owner: ${acc.owner} · Renews ${acc.renewalDate}`,
        severity: acc.healthScore < 60 ? "danger" : "warning",
        href: `/?account=${acc.id}`,
        accountId: acc.id,
        meta: `$${(acc.mrr / 1000).toFixed(1)}k MRR`,
      });
    }
  }

  if (hasPermission(session.permissions, "billing:read") && billingUsage) {
    const pct = Math.round(
      (billingUsage.apiEventsUsed / billingUsage.apiEventsLimit) * 100
    );
    if (pct >= 80) {
      alerts.push({
        id: "quota_api",
        title: `API event quota at ${pct}% of monthly limit`,
        detail: `${(billingUsage.apiEventsUsed / 1_000_000).toFixed(2)}M of ${(billingUsage.apiEventsLimit / 1_000_000).toFixed(1)}M events consumed.`,
        severity: pct >= 90 ? "danger" : "warning",
        href: "/billing",
        meta: `${pct}% used`,
      });
    }
  }

  if (hasPermission(session.permissions, "audit:read") && lastDenied) {
    alerts.push({
      id: `denied_${lastDenied.id}`,
      title: `RBAC denial logged for ${lastDenied.actorName}`,
      detail: lastDenied.details,
      severity: "info",
      href: "/audit",
      meta: lastDenied.resource,
    });
  }

  return alerts;
}

export async function GET() {
  const session = await getCurrentSession();
  const demoLoginEnabled = isDemoPersonaLoginEnabled();
  const needPersonas = Boolean(session?.canImpersonate) || demoLoginEnabled;

  const [allPersonas, roles, alerts] = await Promise.all([
    needPersonas ? getDemoPersonas() : Promise.resolve([]),
    getRolesMap(),
    buildLiveAlerts(session),
  ]);

  return NextResponse.json({
    authenticated: Boolean(session),
    user: session,
    // Impersonation targets are exposed ONLY to verified Super Admin sessions
    personas: session?.canImpersonate ? allPersonas : [],
    // One-click demo accounts are exposed on /login ONLY when demo personas are enabled
    demoPersonas: demoLoginEnabled ? allPersonas : [],
    demoLoginEnabled,
    roles,
    alerts,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid login credentials format." },
        { status: 400 }
      );
    }

    const { email, userId, password } = parsed.data;
    const demoLoginEnabled = isDemoPersonaLoginEnabled();
    let matchedId: string | null = null;
    let matchedStatus: string | null = null;

    if (email) {
      if (!password) {
        return NextResponse.json(
          { error: "Password is required to sign in." },
          { status: 400 }
        );
      }
      const creds = await findUserCredentialsByEmail(email);
      if (!creds || !verifyPassword(password, creds.passwordHash)) {
        return NextResponse.json(
          { error: "Invalid workspace email or password." },
          { status: 401 }
        );
      }
      matchedId = creds.user.id;
      matchedStatus = creds.user.status;
    } else if (userId) {
      if (!demoLoginEnabled) {
        return NextResponse.json(
          {
            error:
              "One-click demo sign-in is disabled. Sign in with your workspace email and password.",
          },
          { status: 403 }
        );
      }
      const matched = await findUserById(userId);
      if (!matched) {
        return NextResponse.json(
          { error: "Workspace account not found." },
          { status: 401 }
        );
      }
      matchedId = matched.id;
      matchedStatus = matched.status;
    } else {
      return NextResponse.json(
        { error: "Provide workspace email and password to sign in." },
        { status: 400 }
      );
    }

    if (matchedStatus === "suspended") {
      return NextResponse.json(
        {
          error:
            "This account is suspended. Contact a Super Admin to reinstate access.",
        },
        { status: 403 }
      );
    }

    const sessionUser = await buildSessionUser(matchedId);
    if (!sessionUser) {
      return NextResponse.json(
        { error: "Unable to initialize session." },
        { status: 500 }
      );
    }

    const roles = await getRolesMap();
    await recordSignInTx(
      matchedId,
      sessionUser,
      roles[sessionUser.role]?.name ?? sessionUser.role
    );

    const needPersonas = sessionUser.canImpersonate || demoLoginEnabled;
    const [allPersonas, alerts] = await Promise.all([
      needPersonas ? getDemoPersonas() : Promise.resolve([]),
      buildLiveAlerts(sessionUser),
    ]);

    const response = NextResponse.json({
      authenticated: true,
      user: sessionUser,
      personas: sessionUser.canImpersonate ? allPersonas : [],
      demoPersonas: demoLoginEnabled ? allPersonas : [],
      demoLoginEnabled,
      roles,
      alerts,
    });
    setSessionCookie(response, matchedId);
    return response;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}

export async function DELETE() {
  const session = await getCurrentSession();
  if (session) {
    await recordSignOutTx(session);
  }
  const response = NextResponse.json({
    authenticated: false,
    user: null,
    personas: [],
    alerts: [],
  });
  clearSessionCookie(response);
  return response;
}
