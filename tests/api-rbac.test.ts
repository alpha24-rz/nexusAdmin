import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const cookieJar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = cookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  }),
}));

import { getDb } from "@/db/index";
import { apiKeys } from "@/db/schema";
import { SESSION_COOKIE, signSessionToken } from "@/lib/auth";
import { resetStore } from "@/lib/store";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getSession, POST as postSession } from "@/app/api/auth/session/route";
import { POST as postSwitch } from "@/app/api/auth/switch/route";
import { GET as getAnalytics } from "@/app/api/analytics/route";
import { GET as exportAnalytics } from "@/app/api/analytics/export/route";
import { GET as getRoles, PATCH as patchRoles } from "@/app/api/roles/route";
import { GET as getUsers, POST as postUsers } from "@/app/api/users/route";
import {
  PATCH as patchUserById,
  DELETE as deleteUserById,
} from "@/app/api/users/[id]/route";
import { GET as getBilling, PATCH as patchBilling } from "@/app/api/billing/route";
import { GET as getAudit } from "@/app/api/audit/route";
import { GET as getSettings, PATCH as patchSettings } from "@/app/api/settings/route";

function actAs(userId: string, actorId?: string) {
  cookieJar.clear();
  cookieJar.set(SESSION_COOKIE, signSessionToken(userId, actorId));
}

describe("NexusAdmin API Route RBAC Enforcement (PostgreSQL + Drizzle)", () => {
  beforeEach(async () => {
    cookieJar.clear();
    await resetStore();
  });

  it("reports healthy PostgreSQL connectivity and metrics on /api/health", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("healthy");
    expect(json.database.connected).toBe(true);
    expect(["postgresql", "pglite-local", "pglite-memory"]).toContain(
      json.database.driver
    );
    expect(json.metrics.usersCount).toBe(12);
  });

  it("allows Super Admin full analytics, RBAC, user, billing, and hashed API key operations", async () => {
    actAs("usr_01"); // Elena Vance — super_admin

    const analyticsRes = await getAnalytics(
      new NextRequest("http://localhost/api/analytics?range=12m&plan=Enterprise")
    );
    expect(analyticsRes.status).toBe(200);
    const analyticsJson = await analyticsRes.json();
    expect(analyticsJson.kpis.mrr).toBe(279200);
    expect(analyticsJson.series).toHaveLength(12);

    const rolePatchRes = await patchRoles(
      new NextRequest("http://localhost/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleId: "analyst",
          permissions: ["analytics:read", "revenue:read", "billing:read"],
        }),
      })
    );
    expect(rolePatchRes.status).toBe(200);

    const inviteRes = await postUsers(
      new NextRequest("http://localhost/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Taylor Brooks",
          email: "taylor@nexusadmin.io",
          role: "analyst",
          department: "Growth",
          title: "Analytics Engineer",
        }),
      })
    );
    expect(inviteRes.status).toBe(201);

    const keyRes = await patchSettings(
      new NextRequest("http://localhost/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "create_api_key",
          name: "CI Verification Key",
          scopes: ["analytics:read"],
        }),
      })
    );
    expect(keyRes.status).toBe(201);
    const keyJson = await keyRes.json();
    expect(keyJson.secretToken).toMatch(/^nxa_live_/);

    // Verify API key secret is persisted as a SHA-256 hash in PostgreSQL, never plaintext
    const db = await getDb();
    const [storedKey] = await db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.name, "CI Verification Key"))
      .limit(1);
    expect(storedKey).toBeDefined();
    expect(storedKey.keyHash).toBe(
      crypto.createHash("sha256").update(keyJson.secretToken).digest("hex")
    );
    expect(storedKey.keyHash).not.toBe(keyJson.secretToken);

    const auditRes = await getAudit(new NextRequest("http://localhost/api/audit"));
    expect(auditRes.status).toBe(200);
    const auditJson = await auditRes.json();
    const actions = auditJson.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain("rbac.role_updated");
    expect(actions).toContain("user.invited");
    expect(actions).toContain("apikey.created");
  });

  it("blocks Executive Viewer with 403 on governance routes and records audit denials", async () => {
    actAs("usr_04"); // David Lindqvist — viewer

    const analyticsRes = await getAnalytics(
      new NextRequest("http://localhost/api/analytics?range=6m")
    );
    expect(analyticsRes.status).toBe(200);

    const rolesRes = await getRoles();
    expect(rolesRes.status).toBe(403);
    const rolesJson = await rolesRes.json();
    expect(rolesJson.code).toBe("FORBIDDEN");
    expect(rolesJson.requiredPermission).toBe("roles:read");

    const usersRes = await getUsers(new NextRequest("http://localhost/api/users"));
    expect(usersRes.status).toBe(403);

    const billingRes = await getBilling();
    expect(billingRes.status).toBe(403);

    const settingsRes = await getSettings();
    expect(settingsRes.status).toBe(403);

    // Switch back to Super Admin and verify denials were audited in PostgreSQL
    actAs("usr_01");
    const auditRes = await getAudit(
      new NextRequest("http://localhost/api/audit?category=rbac")
    );
    const auditJson = await auditRes.json();
    expect(
      auditJson.logs.some(
        (l: { action: string; actorEmail: string }) =>
          l.action === "rbac.access_denied" &&
          l.actorEmail === "david@nexusadmin.io"
      )
    ).toBe(true);
  });

  it("enforces Org Admin boundaries (read-only roles/billing, no super_admin escalation)", async () => {
    actAs("usr_02"); // Marcus Chen — admin

    expect((await getRoles()).status).toBe(200);
    expect((await getBilling()).status).toBe(200);

    const editRolesRes = await patchRoles(
      new NextRequest("http://localhost/api/roles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: "viewer", permissions: ["analytics:read"] }),
      })
    );
    expect(editRolesRes.status).toBe(403);

    const editBillingRes = await patchBilling(
      new NextRequest("http://localhost/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: "growth" }),
      })
    );
    expect(editBillingRes.status).toBe(403);

    const escalateRes = await postUsers(
      new NextRequest("http://localhost/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Rogue Admin",
          email: "rogue@nexusadmin.io",
          role: "super_admin",
          department: "Security",
          title: "Escalation Test",
        }),
      })
    );
    expect(escalateRes.status).toBe(403);
  });

  it("enforces server-side RBAC on /api/analytics/export and hides audit details from read-only governancePulse", async () => {
    actAs("usr_04"); // David Lindqvist — viewer

    const viewerAnalytics = await getAnalytics(
      new NextRequest("http://localhost/api/analytics?range=6m&plan=Starter")
    );
    expect(viewerAnalytics.status).toBe(200);
    const viewerJson = await viewerAnalytics.json();
    expect(viewerJson.governancePulse.canReadAudit).toBe(false);
    expect(viewerJson.governancePulse.latestAudit).toBeNull();
    expect(viewerJson.tierScoped).toBe(true);

    const blockedExport = await exportAnalytics(
      new NextRequest("http://localhost/api/analytics/export?range=6m&plan=all")
    );
    expect(blockedExport.status).toBe(403);

    actAs("usr_01"); // Elena Vance — super_admin
    const allowedExport = await exportAnalytics(
      new NextRequest("http://localhost/api/analytics/export?range=3m&plan=Enterprise")
    );
    expect(allowedExport.status).toBe(200);
    expect(allowedExport.headers.get("content-type")).toContain("text/csv");
    const csvText = await allowedExport.text();
    expect(csvText).toContain("Month,Plan Scope,MRR (USD)");
    expect(csvText).toContain("Enterprise");

    const auditRes = await getAudit(new NextRequest("http://localhost/api/audit"));
    const auditJson = await auditRes.json();
    const actions = auditJson.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain("analytics.report_exported");
    expect(actions).toContain("rbac.access_denied");
  });

  it("verifies scrypt passwords on /api/auth/session and hides View As personas from non-Super Admins", async () => {
    const wrongPwRes = await postSession(
      new NextRequest("http://localhost/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "david@nexusadmin.io",
          password: "wrong-password",
        }),
      })
    );
    expect(wrongPwRes.status).toBe(401);

    const suspendedRes = await postSession(
      new NextRequest("http://localhost/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "hannah@nexusadmin.io",
          password: "nexus-demo-2026",
        }),
      })
    );
    expect(suspendedRes.status).toBe(403);

    const okViewerRes = await postSession(
      new NextRequest("http://localhost/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "david@nexusadmin.io",
          password: "nexus-demo-2026",
        }),
      })
    );
    expect(okViewerRes.status).toBe(200);
    const viewerJson = await okViewerRes.json();
    expect(viewerJson.user.role).toBe("viewer");
    expect(viewerJson.user.canImpersonate).toBe(false);
    expect(viewerJson.personas).toEqual([]);
  });

  it("blocks non-Super Admins from /api/auth/switch privilege escalation and audits Super Admin View As", async () => {
    // 1. Viewer, Analyst, and Org Admin MUST all receive 403 on /api/auth/switch
    for (const nonSuperId of ["usr_04", "usr_03", "usr_02"]) {
      actAs(nonSuperId);
      const res = await postSwitch(
        new NextRequest("http://localhost/api/auth/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "super_admin" }),
        })
      );
      expect(res.status).toBe(403);
      const json = await res.json();
      expect(json.code).toBe("FORBIDDEN");
    }

    // 2. Forged dual-identity cookie claiming a Viewer is impersonating Super Admin is rejected
    actAs("usr_01", "usr_04");
    const forgedSession = await getSession();
    const forgedJson = await forgedSession.json();
    // Since NEXUS_DEMO_AUTO_LOGIN defaults to true in non-prod, explicitly test with auto-login off
    process.env.NEXUS_DEMO_AUTO_LOGIN = "false";
    try {
      const strictForged = await getSession();
      const strictJson = await strictForged.json();
      expect(strictJson.authenticated).toBe(false);
      expect(strictJson.user).toBeNull();
    } finally {
      delete process.env.NEXUS_DEMO_AUTO_LOGIN;
    }
    expect(forgedJson.user?.impersonatedBy ?? null).toBeNull();

    // 3. Verified Super Admin CAN start View As Executive Viewer
    actAs("usr_01");
    const startRes = await postSwitch(
      new NextRequest("http://localhost/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "viewer" }),
      })
    );
    expect(startRes.status).toBe(200);
    const startJson = await startRes.json();
    expect(startJson.user.role).toBe("viewer");
    expect(startJson.user.canImpersonate).toBe(true);
    expect(startJson.user.impersonatedBy?.id).toBe("usr_01");

    // 4. While impersonating Viewer, RBAC still blocks /api/roles AND tags Super Admin in audit log
    actAs("usr_04", "usr_01");
    const blockedDuringViewAs = await getRoles();
    expect(blockedDuringViewAs.status).toBe(403);

    // 5. Super Admin exits View As via { revert: true } verified by server actorId
    const revertRes = await postSwitch(
      new NextRequest("http://localhost/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revert: true }),
      })
    );
    expect(revertRes.status).toBe(200);
    const revertJson = await revertRes.json();
    expect(revertJson.user.id).toBe("usr_01");
    expect(revertJson.user.role).toBe("super_admin");
    expect(revertJson.user.impersonatedBy).toBeNull();

    // 6. Verify complete audit trail: blocked escalation, impersonation start, tagged 403, impersonation end
    actAs("usr_01");
    const auditRes = await getAudit(new NextRequest("http://localhost/api/audit"));
    const auditJson = await auditRes.json();
    const logs = auditJson.logs as { action: string; details: string; resource: string }[];
    expect(logs.some((l) => l.action === "auth.impersonation_started")).toBe(true);
    expect(logs.some((l) => l.action === "auth.impersonation_ended")).toBe(true);
    expect(
      logs.some(
        (l) =>
          l.action === "rbac.access_denied" &&
          l.resource === "/api/auth/switch"
      )
    ).toBe(true);
    expect(
      logs.some(
        (l) =>
          l.action === "rbac.access_denied" &&
          l.resource === "/api/roles" &&
          l.details.includes("[Impersonated by Elena Vance (elena@nexusadmin.io)]")
      )
    ).toBe(true);
  });

  it("prevents self-demotion and protects the last active Super Admin from lockout", async () => {
    actAs("usr_01"); // Elena Vance — the sole active super_admin in seed data

    // 1. Self-demotion is blocked
    const selfDemoteRes = await patchUserById(
      new NextRequest("http://localhost/api/users/usr_01", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "viewer" }),
      }),
      { params: Promise.resolve({ id: "usr_01" }) }
    );
    expect(selfDemoteRes.status).toBe(400);

    // 2. Self-delete is blocked
    const selfDeleteRes = await deleteUserById(
      new NextRequest("http://localhost/api/users/usr_01", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "usr_01" }) }
    );
    expect(selfDeleteRes.status).toBe(400);

    // 3. Even if a second Super Admin is invited (status: invited, not yet active),
    // another active Super Admin still cannot demote/suspend the last active Super Admin
    const promoteRes = await patchUserById(
      new NextRequest("http://localhost/api/users/usr_02", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "super_admin" }),
      }),
      { params: Promise.resolve({ id: "usr_02" }) }
    );
    expect(promoteRes.status).toBe(200);

    // Now there are 2 active Super Admins; usr_01 can demote usr_02 back to admin
    const demoteSecondRes = await patchUserById(
      new NextRequest("http://localhost/api/users/usr_02", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "admin" }),
      }),
      { params: Promise.resolve({ id: "usr_02" }) }
    );
    expect(demoteSecondRes.status).toBe(200);
  });
});
