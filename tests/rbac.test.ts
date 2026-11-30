import { describe, expect, it, beforeEach } from "vitest";
import {
  ALL_PERMISSIONS,
  canAssignRole,
  DEFAULT_ROLES,
  hasPermission,
} from "@/lib/rbac";
import { signSessionToken, verifySessionToken } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { appendAuditLog, getStoreSnapshot, resetStore } from "@/lib/store";

describe("NexusAdmin RBAC Engine", () => {
  it("grants all 16 permissions to super_admin by default", () => {
    expect(DEFAULT_ROLES.super_admin.permissions).toHaveLength(
      ALL_PERMISSIONS.length
    );
    expect(DEFAULT_ROLES.super_admin.locked).toBe(true);
    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission(DEFAULT_ROLES.super_admin.permissions, perm.id)).toBe(
        true
      );
    }
  });

  it("restricts viewer role to read-only analytics and revenue", () => {
    const viewerPerms = DEFAULT_ROLES.viewer.permissions;
    expect(hasPermission(viewerPerms, "analytics:read")).toBe(true);
    expect(hasPermission(viewerPerms, "revenue:read")).toBe(true);
    expect(hasPermission(viewerPerms, "users:read")).toBe(false);
    expect(hasPermission(viewerPerms, "roles:manage")).toBe(false);
    expect(hasPermission(viewerPerms, "billing:manage")).toBe(false);
    expect(hasPermission(viewerPerms, "audit:read")).toBe(false);
  });

  it("prevents Org Admin from escalating privileges to Super Admin", () => {
    expect(canAssignRole("super_admin", "super_admin")).toBe(true);
    expect(canAssignRole("admin", "admin")).toBe(true);
    expect(canAssignRole("admin", "analyst")).toBe(true);
    expect(canAssignRole("admin", "viewer")).toBe(true);
    expect(canAssignRole("admin", "super_admin")).toBe(false);
    expect(canAssignRole("analyst", "viewer")).toBe(false);
    expect(canAssignRole("viewer", "viewer")).toBe(false);
  });
});

describe("NexusAdmin Signed Session Tokens", () => {
  it("signs and verifies valid HMAC-SHA256 session tokens", () => {
    const token = signSessionToken("usr_01");
    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.uid).toBe("usr_01");
  });

  it("rejects tampered session payloads and malformed tokens", () => {
    const token = signSessionToken("usr_01");
    const [payload, sig] = token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ uid: "usr_02", iat: Date.now() }),
      "utf8"
    ).toString("base64url");

    expect(verifySessionToken(`${tamperedPayload}.${sig}`)).toBeNull();
    expect(verifySessionToken(`${payload}.invalidsig`)).toBeNull();
    expect(verifySessionToken("not-a-valid-token")).toBeNull();
  });

  it("encodes and verifies dual-identity impersonation tokens and scrypt passwords", () => {
    const token = signSessionToken("usr_04", "usr_01");
    const verified = verifySessionToken(token);
    expect(verified?.uid).toBe("usr_04");
    expect(verified?.aid).toBe("usr_01");

    const h1 = hashPassword("nexus-demo-2026");
    const h2 = hashPassword("nexus-demo-2026");
    expect(h1).toMatch(/^scrypt\$/);
    expect(h1).not.toBe(h2); // unique random salt per hash
    expect(verifyPassword("nexus-demo-2026", h1)).toBe(true);
    expect(verifyPassword("wrong-password", h1)).toBe(false);
    expect(verifyPassword("nexus-demo-2026", "malformed")).toBe(false);
  });
});

describe("NexusAdmin PostgreSQL Store & Audit Logging", () => {
  beforeEach(async () => {
    await resetStore();
  });

  it("seeds coherent SaaS analytics time-series and users in PostgreSQL", async () => {
    const store = await getStoreSnapshot();
    expect(store.monthlyMetrics).toHaveLength(12);
    expect(store.users.length).toBeGreaterThanOrEqual(10);
    const latest = store.monthlyMetrics[store.monthlyMetrics.length - 1];
    expect(latest.arr).toBe(latest.mrr * 12);
    expect(latest.nrr).toBeGreaterThan(100);
  });

  it("prepends audit log entries with actor metadata", async () => {
    const before = await getStoreSnapshot();
    const initialCount = before.auditLogs.length;

    const entry = await appendAuditLog({
      actor: {
        id: "usr_01",
        name: "Elena Vance",
        email: "elena@nexusadmin.io",
        role: "super_admin",
      },
      action: "rbac.role_updated",
      category: "rbac",
      resource: "Growth Analyst",
      severity: "warning",
      details: "Granted billing:read to Growth Analyst.",
    });

    const after = await getStoreSnapshot();
    expect(after.auditLogs.length).toBe(initialCount + 1);
    expect(after.auditLogs[0].id).toBe(entry.id);
    expect(after.auditLogs[0].action).toBe("rbac.role_updated");
  });
});
