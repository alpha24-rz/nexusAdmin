import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb, type NexusDb } from "@/db/index";
import {
  apiKeys,
  auditLogs,
  billingState,
  channels,
  cohorts,
  enterpriseAccounts,
  featureFlags,
  invoices,
  monthlyMetrics,
  monthlyPlanMetrics,
  regions,
  rolePermissions,
  roles,
  securitySettings,
  users,
} from "@/db/schema";
import { getDefaultDemoPassword, hashPassword } from "@/lib/password";
import { createSeedData } from "@/lib/seed";
import type { PlanTier } from "@/types/nexus";

function hashSeedKey(seedInput: string): string {
  return crypto.createHash("sha256").update(seedInput).digest("hex");
}

export async function populateDatabase(db: NexusDb): Promise<void> {
  const seed = createSeedData();
  const planTiers: PlanTier[] = ["Enterprise", "Growth", "Starter"];

  await db.transaction(async (tx) => {
    // 1. Roles & Permissions (4 roles x 16 permission catalog)
    const roleList = Object.values(seed.roles);
    await tx.insert(roles).values(
      roleList.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        badgeColor: r.badgeColor,
        locked: Boolean(r.locked),
      }))
    );

    const permRows = roleList.flatMap((r) =>
      r.permissions.map((permission) => ({
        roleId: r.id,
        permission,
      }))
    );
    if (permRows.length > 0) {
      await tx.insert(rolePermissions).values(permRows);
    }

    // 2. Team Users (each stored with a unique salted scrypt password hash)
    const demoPassword = getDefaultDemoPassword();
    await tx.insert(users).values(
      seed.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email.toLowerCase(),
        passwordHash: hashPassword(demoPassword),
        roleId: u.role,
        department: u.department,
        title: u.title,
        status: u.status,
        mfaEnabled: u.mfaEnabled,
        lastActiveAt: new Date(u.lastActiveAt),
        createdAt: new Date(u.createdAt),
        region: u.region,
        avatarInitials: u.avatarInitials,
        avatarColor: u.avatarColor,
      }))
    );

    // 3. Monthly Metrics & Per-Tier Breakdown
    await tx.insert(monthlyMetrics).values(
      seed.monthlyMetrics.map((m) => ({
        month: m.month,
        label: m.label,
        mrr: m.mrr,
        arr: m.arr,
        newMrr: m.newMrr,
        expansionMrr: m.expansionMrr,
        contractionMrr: m.contractionMrr,
        churnedMrr: m.churnedMrr,
        activeOrgs: m.activeOrgs,
        activeUsers: m.activeUsers,
        churnRate: m.churnRate,
        nrr: m.nrr,
        cac: m.cac,
        arpa: m.arpa,
        apiCallsMillions: m.apiCallsMillions,
        p95LatencyMs: m.p95LatencyMs,
      }))
    );

    const planMetricRows = seed.monthlyMetrics.flatMap((m) =>
      planTiers.map((tier) => ({
        month: m.month,
        planTier: tier,
        mrr: m.byPlan[tier].mrr,
        orgs: m.byPlan[tier].orgs,
      }))
    );
    await tx.insert(monthlyPlanMetrics).values(planMetricRows);

    // 4. Cohorts, Channels, Regions, Enterprise Accounts
    await tx.insert(cohorts).values(
      seed.cohorts.map((c, idx) => ({
        cohort: c.cohort,
        sortOrder: idx,
        size: c.size,
        retention: c.retention,
      }))
    );

    await tx.insert(channels).values(
      seed.channels.map((c, idx) => ({
        channel: c.channel,
        sortOrder: idx,
        signups: c.signups,
        conversions: c.conversions,
        conversionRate: c.conversionRate,
        cac: c.cac,
        mrrAdded: c.mrrAdded,
        roiMultiple: c.roiMultiple,
      }))
    );

    await tx.insert(regions).values(
      seed.regions.map((r, idx) => ({
        code: r.code,
        sortOrder: idx,
        region: r.region,
        mrr: r.mrr,
        orgs: r.orgs,
        growthPct: r.growthPct,
        sharePct: r.sharePct,
      }))
    );

    await tx.insert(enterpriseAccounts).values(
      seed.accounts.map((a) => ({
        id: a.id,
        company: a.company,
        industry: a.industry,
        plan: a.plan,
        mrr: a.mrr,
        seatsUsed: a.seatsUsed,
        seatsTotal: a.seatsTotal,
        healthScore: a.healthScore,
        trend: a.trend,
        renewalDate: a.renewalDate,
        owner: a.owner,
      }))
    );

    // 5. Billing State & Invoices
    await tx.insert(billingState).values({
      id: "default",
      currentPlanId: seed.billing.currentPlanId,
      billingCycle: seed.billing.billingCycle,
      nextBillingDate: seed.billing.nextBillingDate,
      cardBrand: seed.billing.cardBrand,
      cardLast4: seed.billing.cardLast4,
      billingEmail: seed.billing.billingEmail,
      apiEventsUsed: seed.billing.usage.apiEventsUsed,
      apiEventsLimit: seed.billing.usage.apiEventsLimit,
      seatsUsed: seed.billing.usage.seatsUsed,
      seatsLimit: seed.billing.usage.seatsLimit,
      storageGbUsed: seed.billing.usage.storageGbUsed,
      storageGbLimit: seed.billing.usage.storageGbLimit,
      retentionDays: seed.billing.usage.retentionDays,
      updatedAt: new Date(),
    });

    await tx.insert(invoices).values(
      seed.billing.invoices.map((inv, idx) => ({
        id: inv.id,
        number: inv.number,
        date: inv.date,
        dueDate: inv.dueDate,
        amount: inv.amount,
        status: inv.status,
        plan: inv.plan,
        period: inv.period,
        createdAt: new Date(Date.now() - idx * 86_400_000),
      }))
    );

    // 6. Feature Flags, API Keys, Security Settings
    await tx.insert(featureFlags).values(
      seed.featureFlags.map((f) => ({
        id: f.id,
        key: f.key,
        name: f.name,
        description: f.description,
        enabled: f.enabled,
        rolloutPct: f.rolloutPct,
        environment: f.environment,
        updatedAt: new Date(f.updatedAt),
      }))
    );

    await tx.insert(apiKeys).values(
      seed.apiKeys.map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.prefix,
        keyHash: hashSeedKey(`${k.id}:${k.prefix}`),
        scopes: k.scopes,
        createdBy: k.createdBy,
        createdAt: new Date(k.createdAt),
        lastUsedAt: k.lastUsedAt ? new Date(k.lastUsedAt) : null,
        status: k.status,
      }))
    );

    await tx.insert(securitySettings).values({
      id: "default",
      enforceSso: seed.security.enforceSso,
      requireAdminMfa: seed.security.requireAdminMfa,
      ipAllowlistEnabled: seed.security.ipAllowlistEnabled,
      allowedCidrs: seed.security.allowedCidrs,
      sessionTimeoutHours: seed.security.sessionTimeoutHours,
      webhookSigningEnabled: seed.security.webhookSigningEnabled,
      auditRetentionDays: seed.security.auditRetentionDays,
      updatedAt: new Date(),
    });

    // 7. Initial Audit Logs
    await tx.insert(auditLogs).values(
      seed.auditLogs.map((entry) => ({
        id: entry.id,
        timestamp: new Date(entry.timestamp),
        actorId: entry.actorId,
        actorName: entry.actorName,
        actorEmail: entry.actorEmail,
        actorRole: entry.actorRole,
        action: entry.action,
        category: entry.category,
        resource: entry.resource,
        severity: entry.severity,
        ipAddress: entry.ipAddress,
        details: entry.details,
      }))
    );
  });
}

export async function seedDatabaseIfEmpty(db: NexusDb): Promise<boolean> {
  const existing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(roles);
  if ((existing[0]?.count ?? 0) > 0) {
    // Backfill scrypt password hashes if upgrading an existing database from migration 0000
    const missingHashes = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.passwordHash, ""));
    if (missingHashes.length > 0) {
      const demoPassword = getDefaultDemoPassword();
      await db.transaction(async (tx) => {
        for (const row of missingHashes) {
          await tx
            .update(users)
            .set({ passwordHash: hashPassword(demoPassword) })
            .where(eq(users.id, row.id));
        }
      });
    }
    return false;
  }
  await populateDatabase(db);
  return true;
}

export async function resetDatabase(): Promise<void> {
  const db = await getDb();
  await db.execute(sql`
    TRUNCATE TABLE
      audit_logs,
      api_keys,
      feature_flags,
      security_settings,
      invoices,
      billing_state,
      enterprise_accounts,
      regions,
      channels,
      cohorts,
      monthly_plan_metrics,
      monthly_metrics,
      users,
      role_permissions,
      roles
    CASCADE
  `);
  await populateDatabase(db);
}

