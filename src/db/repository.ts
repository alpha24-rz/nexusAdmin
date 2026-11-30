import crypto from "node:crypto";
import { and, asc, desc, eq, gte, ilike, ne, or, sql } from "drizzle-orm";
import { getDb, type NexusDbOrTx } from "@/db/index";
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
import { ROLE_ORDER } from "@/lib/rbac";
import { hashPassword } from "@/lib/password";
import type {
  ApiKeyRecord,
  AuditCategory,
  AuditLogEntry,
  AuditSeverity,
  BillingState,
  ChannelMetric,
  CohortRow,
  EnterpriseAccount,
  FeatureFlag,
  InvoiceRecord,
  MonthlyMetric,
  Permission,
  PlanTier,
  RegionMetric,
  RoleDefinition,
  RoleId,
  SecuritySettings,
  SessionUser,
  TeamUser,
  UserStatus,
} from "@/types/nexus";

const AVATAR_PALETTE = [
  "#2D4A6F",
  "#2C5E50",
  "#4B5E46",
  "#3F4E6B",
  "#6B4423",
  "#7A3340",
  "#475569",
];

function mapUserRow(row: typeof users.$inferSelect): TeamUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.roleId,
    department: row.department,
    title: row.title,
    status: row.status,
    mfaEnabled: row.mfaEnabled,
    lastActiveAt: row.lastActiveAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    region: row.region,
    avatarInitials: row.avatarInitials,
    avatarColor: row.avatarColor,
  };
}

function mapAuditRow(row: typeof auditLogs.$inferSelect): AuditLogEntry {
  return {
    id: row.id,
    timestamp: row.timestamp.toISOString(),
    actorId: row.actorId,
    actorName: row.actorName,
    actorEmail: row.actorEmail,
    actorRole: row.actorRole,
    action: row.action,
    category: row.category,
    resource: row.resource,
    severity: row.severity,
    ipAddress: row.ipAddress,
    details: row.details,
  };
}

function mapFeatureFlagRow(row: typeof featureFlags.$inferSelect): FeatureFlag {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    enabled: row.enabled,
    rolloutPct: row.rolloutPct,
    environment: row.environment,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapApiKeyRow(row: typeof apiKeys.$inferSelect): ApiKeyRecord {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    status: row.status,
  };
}

function mapInvoiceRow(row: typeof invoices.$inferSelect): InvoiceRecord {
  return {
    id: row.id,
    number: row.number,
    date: row.date,
    dueDate: row.dueDate,
    amount: row.amount,
    status: row.status,
    plan: row.plan,
    period: row.period,
  };
}

export async function insertAuditLog(
  dbOrTx: NexusDbOrTx,
  input: {
    actor: Pick<SessionUser, "id" | "name" | "email" | "role"> & {
      impersonatedBy?: SessionUser["impersonatedBy"];
    };
    action: string;
    category: AuditCategory;
    resource: string;
    severity?: AuditSeverity;
    details: string;
    ipAddress?: string;
  }
): Promise<AuditLogEntry> {
  const id = `aud_${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date();
  const attribution = input.actor.impersonatedBy
    ? ` [Impersonated by ${input.actor.impersonatedBy.name} (${input.actor.impersonatedBy.email})]`
    : "";
  const [inserted] = await dbOrTx
    .insert(auditLogs)
    .values({
      id,
      timestamp: now,
      actorId: input.actor.id,
      actorName: input.actor.name,
      actorEmail: input.actor.email,
      actorRole: input.actor.role,
      action: input.action,
      category: input.category,
      resource: input.resource,
      severity: input.severity ?? "info",
      ipAddress: input.ipAddress ?? "104.28.42.19",
      details: `${input.details}${attribution}`,
    })
    .returning();
  return mapAuditRow(inserted);
}

export async function getRolesMap(
  dbOrTx?: NexusDbOrTx
): Promise<Record<RoleId, RoleDefinition>> {
  const db = dbOrTx ?? (await getDb());
  const [roleRows, permRows] = await Promise.all([
    db.select().from(roles),
    db.select().from(rolePermissions),
  ]);

  const permByRole = new Map<RoleId, Permission[]>();
  for (const row of permRows) {
    const list = permByRole.get(row.roleId) ?? [];
    list.push(row.permission);
    permByRole.set(row.roleId, list);
  }

  const map = {} as Record<RoleId, RoleDefinition>;
  for (const r of roleRows) {
    map[r.id] = {
      id: r.id,
      name: r.name,
      description: r.description,
      badgeColor: r.badgeColor,
      permissions: permByRole.get(r.id) ?? [],
      locked: r.locked,
    };
  }
  return map;
}

export async function getRolePermissionsFromDb(
  roleId: RoleId,
  dbOrTx?: NexusDbOrTx
): Promise<Permission[]> {
  const db = dbOrTx ?? (await getDb());
  const rows = await db
    .select({ permission: rolePermissions.permission })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, roleId));
  return rows.map((r) => r.permission);
}

export async function findUserById(id: string): Promise<TeamUser | null> {
  const db = await getDb();
  const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return row ? mapUserRow(row) : null;
}

export async function findUserByEmail(email: string): Promise<TeamUser | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(users)
    .where(ilike(users.email, email.trim()))
    .limit(1);
  return row ? mapUserRow(row) : null;
}

export async function findUserCredentialsByEmail(
  email: string
): Promise<{ user: TeamUser; passwordHash: string } | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(users)
    .where(ilike(users.email, email.trim()))
    .limit(1);
  if (!row) return null;
  return { user: mapUserRow(row), passwordHash: row.passwordHash };
}

export async function findActiveUserByRole(
  roleId: RoleId
): Promise<TeamUser | null> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(users)
    .where(and(eq(users.roleId, roleId), eq(users.status, "active")))
    .orderBy(asc(users.id))
    .limit(1);
  return row ? mapUserRow(row) : null;
}

export async function countActiveSuperAdmins(): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.roleId, "super_admin"), eq(users.status, "active")));
  return row?.count ?? 0;
}

export async function getDemoPersonasFromDb() {
  const db = await getDb();
  const [activeUsers, rolesMap] = await Promise.all([
    db
      .select()
      .from(users)
      .where(eq(users.status, "active"))
      .orderBy(asc(users.id)),
    getRolesMap(db),
  ]);

  return ROLE_ORDER.map((roleId) => {
    const user = activeUsers.find((u) => u.roleId === roleId);
    const roleDef = rolesMap[roleId];
    if (!user || !roleDef) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.roleId,
      roleName: roleDef.name,
      title: user.title,
      avatarInitials: user.avatarInitials,
      avatarColor: user.avatarColor,
      permissionCount: roleDef.permissions.length,
    };
  }).filter((p): p is NonNullable<typeof p> => p !== null);
}

export async function getRoleMemberCounts(): Promise<Record<RoleId, number>> {
  const db = await getDb();
  const rows = await db
    .select({
      roleId: users.roleId,
      count: sql<number>`count(*)::int`,
    })
    .from(users)
    .groupBy(users.roleId);

  const counts: Record<RoleId, number> = {
    super_admin: 0,
    admin: 0,
    analyst: 0,
    viewer: 0,
  };
  for (const row of rows) {
    counts[row.roleId] = row.count;
  }
  return counts;
}

export async function getUsersWithSummary(filters: {
  query?: string;
  role?: string;
  status?: string;
}) {
  const db = await getDb();
  const conditions = [];

  const q = filters.query?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(users.name, pattern),
        ilike(users.email, pattern),
        ilike(users.department, pattern),
        ilike(users.title, pattern)
      )
    );
  }
  if (
    filters.role &&
    filters.role !== "all" &&
    ["super_admin", "admin", "analyst", "viewer"].includes(filters.role)
  ) {
    conditions.push(eq(users.roleId, filters.role as RoleId));
  }
  if (
    filters.status &&
    filters.status !== "all" &&
    ["active", "invited", "suspended"].includes(filters.status)
  ) {
    conditions.push(eq(users.status, filters.status as UserStatus));
  }

  const [filteredRows, summaryRows] = await Promise.all([
    db
      .select()
      .from(users)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(users.createdAt), asc(users.id)),
    db
      .select({
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${users.status} = 'active')::int`,
        invited: sql<number>`count(*) filter (where ${users.status} = 'invited')::int`,
        suspended: sql<number>`count(*) filter (where ${users.status} = 'suspended')::int`,
        mfaEnabledCount: sql<number>`count(*) filter (where ${users.mfaEnabled} = true)::int`,
      })
      .from(users),
  ]);

  const agg = summaryRows[0] ?? {
    total: 0,
    active: 0,
    invited: 0,
    suspended: 0,
    mfaEnabledCount: 0,
  };

  return {
    users: filteredRows.map(mapUserRow),
    summary: {
      total: agg.total,
      active: agg.active,
      invited: agg.invited,
      suspended: agg.suspended,
      mfaAdoptionPct: Math.round(
        (agg.mfaEnabledCount / Math.max(agg.total, 1)) * 100
      ),
    },
  };
}

export async function getAuditLogsWithCounts(filters: {
  query?: string;
  category?: string;
  severity?: string;
  limit?: number;
}) {
  const db = await getDb();
  const conditions = [];

  const q = filters.query?.trim();
  if (q) {
    const pattern = `%${q}%`;
    conditions.push(
      or(
        ilike(auditLogs.actorName, pattern),
        ilike(auditLogs.actorEmail, pattern),
        ilike(auditLogs.action, pattern),
        ilike(auditLogs.resource, pattern),
        ilike(auditLogs.details, pattern)
      )
    );
  }
  if (
    filters.category &&
    filters.category !== "all" &&
    ["auth", "users", "rbac", "billing", "security", "analytics"].includes(
      filters.category
    )
  ) {
    conditions.push(eq(auditLogs.category, filters.category as AuditCategory));
  }
  if (
    filters.severity &&
    filters.severity !== "all" &&
    ["info", "warning", "critical"].includes(filters.severity)
  ) {
    conditions.push(eq(auditLogs.severity, filters.severity as AuditSeverity));
  }

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(auditLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(auditLogs.timestamp))
      .limit(filters.limit ?? 200),
    db
      .select({
        total: sql<number>`count(*)::int`,
        critical: sql<number>`count(*) filter (where ${auditLogs.severity} = 'critical')::int`,
        warning: sql<number>`count(*) filter (where ${auditLogs.severity} = 'warning')::int`,
        info: sql<number>`count(*) filter (where ${auditLogs.severity} = 'info')::int`,
      })
      .from(auditLogs),
  ]);

  const agg = countRows[0] ?? { total: 0, critical: 0, warning: 0, info: 0 };
  return {
    logs: rows.map(mapAuditRow),
    counts: agg,
  };
}

export async function getMonthlyMetricsFromDb(): Promise<MonthlyMetric[]> {
  const db = await getDb();
  const [metricRows, planRows] = await Promise.all([
    db.select().from(monthlyMetrics).orderBy(asc(monthlyMetrics.month)),
    db.select().from(monthlyPlanMetrics),
  ]);

  const byMonth = new Map<
    string,
    Record<PlanTier, { mrr: number; orgs: number }>
  >();

  for (const row of planRows) {
    const existing = byMonth.get(row.month) ?? {
      Enterprise: { mrr: 0, orgs: 0 },
      Growth: { mrr: 0, orgs: 0 },
      Starter: { mrr: 0, orgs: 0 },
    };
    existing[row.planTier] = { mrr: row.mrr, orgs: row.orgs };
    byMonth.set(row.month, existing);
  }

  return metricRows.map((m) => ({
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
    byPlan: byMonth.get(m.month) ?? {
      Enterprise: { mrr: 0, orgs: 0 },
      Growth: { mrr: 0, orgs: 0 },
      Starter: { mrr: 0, orgs: 0 },
    },
  }));
}

export async function getAnalyticsDataset() {
  const db = await getDb();
  const [
    series,
    cohortRows,
    channelRows,
    regionRows,
    accountRows,
    rolesMap,
    latestAuditRows,
    auditStatsRows,
  ] = await Promise.all([
    getMonthlyMetricsFromDb(),
    db.select().from(cohorts).orderBy(asc(cohorts.sortOrder)),
    db.select().from(channels).orderBy(asc(channels.sortOrder)),
    db.select().from(regions).orderBy(asc(regions.sortOrder)),
    db.select().from(enterpriseAccounts).orderBy(asc(enterpriseAccounts.id)),
    getRolesMap(db),
    db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.timestamp))
      .limit(1),
    db
      .select({
        total: sql<number>`count(*)::int`,
        denied: sql<number>`count(*) filter (where ${auditLogs.action} = 'rbac.access_denied')::int`,
      })
      .from(auditLogs),
  ]);

  const latestAudit = latestAuditRows[0] ? mapAuditRow(latestAuditRows[0]) : null;
  const anchorTime = latestAudit
    ? new Date(latestAudit.timestamp).getTime()
    : Date.now();
  const cutoff = new Date(anchorTime - 24 * 60 * 60 * 1000);

  const [count24hRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(auditLogs)
    .where(gte(auditLogs.timestamp, cutoff));

  return {
    monthlyMetrics: series,
    cohorts: cohortRows.map<CohortRow>((c) => ({
      cohort: c.cohort,
      size: c.size,
      retention: c.retention,
    })),
    channels: channelRows.map<ChannelMetric>((c) => ({
      channel: c.channel,
      signups: c.signups,
      conversions: c.conversions,
      conversionRate: c.conversionRate,
      cac: c.cac,
      mrrAdded: c.mrrAdded,
      roiMultiple: c.roiMultiple,
    })),
    regions: regionRows.map<RegionMetric>((r) => ({
      region: r.region,
      code: r.code,
      mrr: r.mrr,
      orgs: r.orgs,
      growthPct: r.growthPct,
      sharePct: r.sharePct,
    })),
    accounts: accountRows.map<EnterpriseAccount>((a) => ({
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
    })),
    roles: rolesMap,
    auditSummary: {
      totalAuditEvents: auditStatsRows[0]?.total ?? 0,
      deniedCount: auditStatsRows[0]?.denied ?? 0,
      auditCount24h: count24hRow?.count ?? 0,
      latestAudit,
    },
  };
}

export async function getBillingSnapshot(): Promise<BillingState> {
  const db = await getDb();
  const [stateRows, invoiceRows] = await Promise.all([
    db.select().from(billingState).where(eq(billingState.id, "default")).limit(1),
    db
      .select()
      .from(invoices)
      .orderBy(desc(invoices.date), desc(invoices.createdAt)),
  ]);

  const row = stateRows[0];
  if (!row) {
    throw new Error("Billing state not initialized in PostgreSQL");
  }

  return {
    currentPlanId: row.currentPlanId,
    billingCycle: row.billingCycle,
    nextBillingDate: row.nextBillingDate,
    cardBrand: row.cardBrand,
    cardLast4: row.cardLast4,
    billingEmail: row.billingEmail,
    usage: {
      apiEventsUsed: row.apiEventsUsed,
      apiEventsLimit: row.apiEventsLimit,
      seatsUsed: row.seatsUsed,
      seatsLimit: row.seatsLimit,
      storageGbUsed: row.storageGbUsed,
      storageGbLimit: row.storageGbLimit,
      retentionDays: row.retentionDays,
    },
    invoices: invoiceRows.map(mapInvoiceRow),
  };
}

export async function getSettingsSnapshot(): Promise<{
  featureFlags: FeatureFlag[];
  apiKeys: ApiKeyRecord[];
  security: SecuritySettings;
}> {
  const db = await getDb();
  const [flagRows, keyRows, secRows] = await Promise.all([
    db.select().from(featureFlags).orderBy(asc(featureFlags.id)),
    db.select().from(apiKeys).orderBy(desc(apiKeys.createdAt)),
    db
      .select()
      .from(securitySettings)
      .where(eq(securitySettings.id, "default"))
      .limit(1),
  ]);

  const sec = secRows[0];
  if (!sec) {
    throw new Error("Security settings not initialized in PostgreSQL");
  }

  return {
    featureFlags: flagRows.map(mapFeatureFlagRow),
    apiKeys: keyRows.map(mapApiKeyRow),
    security: {
      enforceSso: sec.enforceSso,
      requireAdminMfa: sec.requireAdminMfa,
      ipAllowlistEnabled: sec.ipAllowlistEnabled,
      allowedCidrs: sec.allowedCidrs,
      sessionTimeoutHours: sec.sessionTimeoutHours,
      webhookSigningEnabled: sec.webhookSigningEnabled,
      auditRetentionDays: sec.auditRetentionDays,
    },
  };
}

export async function getAlertSourceData() {
  const db = await getDb();
  const [atRiskAccounts, billingRows, deniedRows] = await Promise.all([
    db
      .select()
      .from(enterpriseAccounts)
      .where(eq(enterpriseAccounts.trend, "at_risk"))
      .orderBy(asc(enterpriseAccounts.healthScore)),
    db
      .select({
        apiEventsUsed: billingState.apiEventsUsed,
        apiEventsLimit: billingState.apiEventsLimit,
      })
      .from(billingState)
      .where(eq(billingState.id, "default"))
      .limit(1),
    db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, "rbac.access_denied"))
      .orderBy(desc(auditLogs.timestamp))
      .limit(1),
  ]);

  return {
    atRiskAccounts: atRiskAccounts.map<EnterpriseAccount>((a) => ({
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
    })),
    billingUsage: billingRows[0] ?? null,
    lastDenied: deniedRows[0] ? mapAuditRow(deniedRows[0]) : null,
  };
}

export async function getHealthMetricsFromDb() {
  const db = await getDb();
  const [userCountRow, auditCountRow] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(users),
    db.select({ count: sql<number>`count(*)::int` }).from(auditLogs),
  ]);
  return {
    usersCount: userCountRow[0]?.count ?? 0,
    auditEntries: auditCountRow[0]?.count ?? 0,
  };
}

// ============================================================
// Transactional Mutations (ACID: Data Mutation + Audit Entry)
// ============================================================

export async function recordAccessDeniedTx(
  session: SessionUser,
  permission: Permission,
  resourceLabel?: string
) {
  const db = await getDb();
  return insertAuditLog(db, {
    actor: session,
    action: "rbac.access_denied",
    category: "rbac",
    resource: resourceLabel || permission,
    severity: "warning",
    details: `Blocked ${session.role} attempt requiring ${permission} permission.`,
  });
}

export async function recordSignInTx(
  userId: string,
  sessionUser: SessionUser,
  roleName: string
) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ lastActiveAt: new Date() })
      .where(eq(users.id, userId));

    await insertAuditLog(tx, {
      actor: sessionUser,
      action: "auth.signed_in",
      category: "auth",
      resource: sessionUser.email,
      severity: "info",
      details: `Authenticated via workspace login as ${roleName}.`,
    });
  });
}

export async function recordSignOutTx(sessionUser: SessionUser) {
  const db = await getDb();
  await insertAuditLog(db, {
    actor: sessionUser,
    action: "auth.signed_out",
    category: "auth",
    resource: sessionUser.email,
    severity: "info",
    details: "Terminated active NexusAdmin dashboard session.",
  });
}

export async function recordImpersonationStartedTx(
  realActor: Pick<SessionUser, "id" | "name" | "email" | "role">,
  targetUser: SessionUser,
  targetRoleName: string
) {
  const db = await getDb();
  await insertAuditLog(db, {
    actor: realActor,
    action: "auth.impersonation_started",
    category: "auth",
    resource: `${targetUser.name} (${targetRoleName})`,
    severity: "warning",
    details: `Super Admin ${realActor.name} started View As impersonation of ${targetUser.name} (${targetUser.role}).`,
  });
}

export async function recordImpersonationEndedTx(
  realActor: Pick<SessionUser, "id" | "name" | "email" | "role">,
  previousTarget: Pick<SessionUser, "name" | "role">
) {
  const db = await getDb();
  await insertAuditLog(db, {
    actor: realActor,
    action: "auth.impersonation_ended",
    category: "auth",
    resource: realActor.email,
    severity: "info",
    details: `Super Admin ${realActor.name} exited View As impersonation of ${previousTarget.name} (${previousTarget.role}).`,
  });
}

export async function recordImpersonationDeniedTx(
  session: SessionUser,
  requestedTarget: string
) {
  const db = await getDb();
  await insertAuditLog(db, {
    actor: session,
    action: "rbac.access_denied",
    category: "rbac",
    resource: "/api/auth/switch",
    severity: "critical",
    details: `Blocked non-Super Admin (${session.role}) attempt to impersonate "${requestedTarget}".`,
  });
}

export async function recordAnalyticsExportTx(
  session: SessionUser,
  filename: string,
  rowCount: number,
  planFilter: string
) {
  const db = await getDb();
  return insertAuditLog(db, {
    actor: session,
    action: "analytics.report_exported",
    category: "analytics",
    resource: filename,
    severity: "info",
    details: `Server-verified CSV export of ${rowCount} monthly periods (scope: ${planFilter}).`,
  });
}

export async function recordCustomAuditExportTx(
  session: SessionUser,
  input: {
    resource: string;
    category: "analytics" | "audit" | "users" | "billing";
    details: string;
  }
) {
  const db = await getDb();
  const mappedCategory: AuditCategory =
    input.category === "audit" ? "security" : input.category;
  return insertAuditLog(db, {
    actor: session,
    action: `${input.category}.exported`,
    category: mappedCategory,
    resource: input.resource,
    severity: input.category === "audit" ? "warning" : "info",
    details: input.details,
  });
}

export async function inviteUserTx(
  input: {
    name: string;
    email: string;
    role: RoleId;
    department: string;
    title: string;
    region: string;
  },
  actor: SessionUser
): Promise<TeamUser> {
  const db = await getDb();
  const initials = input.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");

  return db.transaction(async (tx) => {
    const [countRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(users);
    const [roleRow] = await tx
      .select({ name: roles.name })
      .from(roles)
      .where(eq(roles.id, input.role))
      .limit(1);

    const now = new Date();
    const [inserted] = await tx
      .insert(users)
      .values({
        id: `usr_${crypto.randomBytes(3).toString("hex")}`,
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
        roleId: input.role,
        department: input.department,
        title: input.title,
        status: "invited",
        mfaEnabled: false,
        lastActiveAt: now,
        createdAt: now,
        region: input.region,
        avatarInitials: initials || "NX",
        avatarColor:
          AVATAR_PALETTE[(countRow?.count ?? 0) % AVATAR_PALETTE.length],
      })
      .returning();

    const [activeSeatsRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(ne(users.status, "suspended"));

    await tx
      .update(billingState)
      .set({
        seatsUsed: (activeSeatsRow?.count ?? 0) + 36,
        updatedAt: now,
      })
      .where(eq(billingState.id, "default"));

    await insertAuditLog(tx, {
      actor,
      action: "user.invited",
      category: "users",
      resource: inserted.email,
      severity: input.role === "super_admin" ? "warning" : "info",
      details: `Invited ${inserted.name} (${inserted.title}) to ${inserted.department} as ${roleRow?.name ?? input.role}.`,
    });

    return mapUserRow(inserted);
  });
}

export async function updateUserTx(
  id: string,
  patch: {
    role?: RoleId;
    status?: UserStatus;
    mfaEnabled?: boolean;
    department?: string;
    title?: string;
  },
  actor: SessionUser
): Promise<TeamUser | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!existing) return null;

    const changes: string[] = [];
    const updates: Partial<typeof users.$inferInsert> = {};

    if (patch.role && patch.role !== existing.roleId) {
      changes.push(`role ${existing.roleId} → ${patch.role}`);
      updates.roleId = patch.role;
    }
    if (patch.status && patch.status !== existing.status) {
      changes.push(`status ${existing.status} → ${patch.status}`);
      updates.status = patch.status;
    }
    if (
      typeof patch.mfaEnabled === "boolean" &&
      patch.mfaEnabled !== existing.mfaEnabled
    ) {
      changes.push(`MFA ${patch.mfaEnabled ? "enabled" : "disabled"}`);
      updates.mfaEnabled = patch.mfaEnabled;
    }
    if (patch.department && patch.department !== existing.department) {
      changes.push(`department → ${patch.department}`);
      updates.department = patch.department;
    }
    if (patch.title && patch.title !== existing.title) {
      changes.push(`title → ${patch.title}`);
      updates.title = patch.title;
    }

    let updatedRow = existing;
    if (Object.keys(updates).length > 0) {
      const [row] = await tx
        .update(users)
        .set(updates)
        .where(eq(users.id, id))
        .returning();
      updatedRow = row;
    }

    if (updates.status !== undefined) {
      const [activeSeatsRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(ne(users.status, "suspended"));
      await tx
        .update(billingState)
        .set({
          seatsUsed: (activeSeatsRow?.count ?? 0) + 36,
          updatedAt: new Date(),
        })
        .where(eq(billingState.id, "default"));
    }

    if (changes.length > 0) {
      await insertAuditLog(tx, {
        actor,
        action:
          patch.status === "suspended"
            ? "user.status_suspended"
            : "user.updated",
        category: "users",
        resource: updatedRow.email,
        severity:
          patch.role === "super_admin" || patch.status === "suspended"
            ? "warning"
            : "info",
        details: `Updated ${updatedRow.name}: ${changes.join(", ")}.`,
      });
    }

    return mapUserRow(updatedRow);
  });
}

export async function deleteUserTx(
  id: string,
  actor: SessionUser
): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(users)
      .where(eq(users.id, id))
      .returning();
    if (!removed) return false;

    const [activeSeatsRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(ne(users.status, "suspended"));

    await tx
      .update(billingState)
      .set({
        seatsUsed: (activeSeatsRow?.count ?? 0) + 36,
        updatedAt: new Date(),
      })
      .where(eq(billingState.id, "default"));

    await insertAuditLog(tx, {
      actor,
      action: "user.deleted",
      category: "users",
      resource: removed.email,
      severity: "critical",
      details: `Permanently removed ${removed.name} (${removed.roleId}) from workspace directory.`,
    });

    return true;
  });
}

export async function updateRolePermissionsTx(
  roleId: RoleId,
  sanitized: Permission[],
  actor: SessionUser
): Promise<RoleDefinition> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [roleRow] = await tx
      .select()
      .from(roles)
      .where(eq(roles.id, roleId))
      .limit(1);
    if (!roleRow) {
      throw new Error(`Role "${roleId}" not found`);
    }

    const prevPerms = await getRolePermissionsFromDb(roleId, tx);
    const prevSet = new Set(prevPerms);
    const nextSet = new Set(sanitized);
    const added = sanitized.filter((p) => !prevSet.has(p));
    const removed = prevPerms.filter((p) => !nextSet.has(p));

    if (added.length > 0 || removed.length > 0) {
      await tx
        .delete(rolePermissions)
        .where(eq(rolePermissions.roleId, roleId));
      if (sanitized.length > 0) {
        await tx.insert(rolePermissions).values(
          sanitized.map((permission) => ({
            roleId,
            permission,
          }))
        );
      }

      const diffParts: string[] = [];
      if (added.length) diffParts.push(`granted [${added.join(", ")}]`);
      if (removed.length) diffParts.push(`revoked [${removed.join(", ")}]`);

      await insertAuditLog(tx, {
        actor,
        action: "rbac.role_updated",
        category: "rbac",
        resource: roleRow.name,
        severity: added.some((p) =>
          [
            "roles:manage",
            "users:delete",
            "billing:manage",
            "settings:manage",
          ].includes(p)
        )
          ? "critical"
          : "warning",
        details: `Modified ${roleRow.name} policy: ${diffParts.join("; ")}.`,
      });
    }

    return {
      id: roleRow.id,
      name: roleRow.name,
      description: roleRow.description,
      badgeColor: roleRow.badgeColor,
      permissions: sanitized,
      locked: roleRow.locked,
    };
  });
}

export async function updateBillingTx(
  patch: {
    planId?: "starter" | "growth" | "enterprise";
    billingCycle?: "monthly" | "annual";
    billingEmail?: string;
  },
  planCatalog: Record<
    "starter" | "growth" | "enterprise",
    {
      readonly id: string;
      readonly name: string;
      readonly monthlyPrice: number;
      readonly annualMonthlyPrice: number;
      readonly apiEventsLimit: number;
      readonly seatsLimit: number;
      readonly storageGbLimit: number;
      readonly retentionDays: number;
    }
  >,
  actor: SessionUser
): Promise<BillingState> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(billingState)
      .where(eq(billingState.id, "default"))
      .limit(1);
    if (!current) {
      throw new Error("Billing state not found");
    }

    const changes: string[] = [];
    const updates: Partial<typeof billingState.$inferInsert> = {};
    let nextPlanId = current.currentPlanId;
    let nextCycle = current.billingCycle;

    if (patch.billingCycle && patch.billingCycle !== current.billingCycle) {
      changes.push(`billing cycle ${current.billingCycle} → ${patch.billingCycle}`);
      updates.billingCycle = patch.billingCycle;
      nextCycle = patch.billingCycle;
    }

    if (patch.planId && patch.planId !== current.currentPlanId) {
      const prevName = planCatalog[current.currentPlanId].name;
      const nextPlan = planCatalog[patch.planId];
      nextPlanId = patch.planId;
      updates.currentPlanId = patch.planId;
      updates.apiEventsLimit = nextPlan.apiEventsLimit;
      updates.seatsLimit = nextPlan.seatsLimit;
      updates.storageGbLimit = nextPlan.storageGbLimit;
      updates.retentionDays = nextPlan.retentionDays;
      changes.push(`plan ${prevName} → ${nextPlan.name}`);

      const amount =
        nextCycle === "annual"
          ? nextPlan.annualMonthlyPrice
          : nextPlan.monthlyPrice;

      await tx.insert(invoices).values({
        id: `inv_${crypto.randomBytes(3).toString("hex")}`,
        number: `NX-2026-${Math.floor(1200 + Math.random() * 800)}`,
        date: new Date().toISOString().slice(0, 10),
        dueDate: new Date(Date.now() + 14 * 86_400_000)
          .toISOString()
          .slice(0, 10),
        amount,
        status: "paid",
        plan: nextPlan.name,
        period: "Prorated Adjustment",
        createdAt: new Date(),
      });
    }

    if (patch.billingEmail && patch.billingEmail !== current.billingEmail) {
      changes.push(`billing email → ${patch.billingEmail}`);
      updates.billingEmail = patch.billingEmail;
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = new Date();
      await tx
        .update(billingState)
        .set(updates)
        .where(eq(billingState.id, "default"));
    }

    if (changes.length > 0) {
      await insertAuditLog(tx, {
        actor,
        action: "billing.subscription_updated",
        category: "billing",
        resource: planCatalog[nextPlanId].name,
        severity: "warning",
        details: `Updated workspace subscription: ${changes.join(", ")}.`,
      });
    }
  });

  return getBillingSnapshot();
}

export async function updateFeatureFlagTx(
  flagId: string,
  patch: { enabled?: boolean; rolloutPct?: number },
  actor: SessionUser
): Promise<FeatureFlag | null> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [flag] = await tx
      .select()
      .from(featureFlags)
      .where(eq(featureFlags.id, flagId))
      .limit(1);
    if (!flag) return null;

    const notes: string[] = [];
    const updates: Partial<typeof featureFlags.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof patch.enabled === "boolean" && patch.enabled !== flag.enabled) {
      updates.enabled = patch.enabled;
      notes.push(patch.enabled ? "enabled" : "disabled");
    }
    if (
      typeof patch.rolloutPct === "number" &&
      patch.rolloutPct !== flag.rolloutPct
    ) {
      notes.push(`rollout ${flag.rolloutPct}% → ${patch.rolloutPct}%`);
      updates.rolloutPct = patch.rolloutPct;
    }

    const [updated] = await tx
      .update(featureFlags)
      .set(updates)
      .where(eq(featureFlags.id, flagId))
      .returning();

    if (notes.length > 0) {
      await insertAuditLog(tx, {
        actor,
        action: "flag.updated",
        category: "security",
        resource: updated.key,
        severity: updated.environment === "production" ? "warning" : "info",
        details: `Updated feature flag "${updated.name}": ${notes.join(", ")}.`,
      });
    }

    return mapFeatureFlagRow(updated);
  });
}

export async function updateSecuritySettingsTx(
  patch: {
    enforceSso?: boolean;
    requireAdminMfa?: boolean;
    ipAllowlistEnabled?: boolean;
    webhookSigningEnabled?: boolean;
    sessionTimeoutHours?: number;
  },
  actor: SessionUser
): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(securitySettings)
      .where(eq(securitySettings.id, "default"))
      .limit(1);
    if (!current) return;

    const notes: string[] = [];
    const updates: Partial<typeof securitySettings.$inferInsert> = {};

    if (
      typeof patch.enforceSso === "boolean" &&
      patch.enforceSso !== current.enforceSso
    ) {
      updates.enforceSso = patch.enforceSso;
      notes.push(`SSO enforcement ${patch.enforceSso ? "ON" : "OFF"}`);
    }
    if (
      typeof patch.requireAdminMfa === "boolean" &&
      patch.requireAdminMfa !== current.requireAdminMfa
    ) {
      updates.requireAdminMfa = patch.requireAdminMfa;
      notes.push(`Admin MFA ${patch.requireAdminMfa ? "ON" : "OFF"}`);
    }
    if (
      typeof patch.ipAllowlistEnabled === "boolean" &&
      patch.ipAllowlistEnabled !== current.ipAllowlistEnabled
    ) {
      updates.ipAllowlistEnabled = patch.ipAllowlistEnabled;
      notes.push(`IP Allowlist ${patch.ipAllowlistEnabled ? "ON" : "OFF"}`);
    }
    if (
      typeof patch.webhookSigningEnabled === "boolean" &&
      patch.webhookSigningEnabled !== current.webhookSigningEnabled
    ) {
      updates.webhookSigningEnabled = patch.webhookSigningEnabled;
      notes.push(`Webhook HMAC ${patch.webhookSigningEnabled ? "ON" : "OFF"}`);
    }
    if (
      typeof patch.sessionTimeoutHours === "number" &&
      patch.sessionTimeoutHours !== current.sessionTimeoutHours
    ) {
      updates.sessionTimeoutHours = patch.sessionTimeoutHours;
      notes.push(`Session TTL → ${patch.sessionTimeoutHours}h`);
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = new Date();
      await tx
        .update(securitySettings)
        .set(updates)
        .where(eq(securitySettings.id, "default"));
    }

    if (notes.length > 0) {
      await insertAuditLog(tx, {
        actor,
        action: "security.policy_updated",
        category: "security",
        resource: "Workspace Security Policy",
        severity: "warning",
        details: `Modified security controls: ${notes.join(", ")}.`,
      });
    }
  });
}

export async function createApiKeyTx(
  input: {
    name: string;
    scopes: string[];
    rawSecret: string;
    prefix: string;
  },
  actor: SessionUser
): Promise<ApiKeyRecord> {
  const db = await getDb();
  const keyHash = crypto
    .createHash("sha256")
    .update(input.rawSecret)
    .digest("hex");

  return db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(apiKeys)
      .values({
        id: `key_${crypto.randomBytes(3).toString("hex")}`,
        name: input.name,
        prefix: input.prefix,
        keyHash,
        scopes: input.scopes,
        createdBy: actor.name,
        createdAt: new Date(),
        lastUsedAt: null,
        status: "active",
      })
      .returning();

    await insertAuditLog(tx, {
      actor,
      action: "apikey.created",
      category: "security",
      resource: `${input.name} (${input.prefix})`,
      severity: "warning",
      details: `Provisioned scoped API key with scopes [${input.scopes.join(", ")}].`,
    });

    return mapApiKeyRow(inserted);
  });
}

export async function revokeApiKeyTx(
  keyId: string,
  actor: SessionUser
): Promise<boolean> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(apiKeys)
      .set({ status: "revoked" })
      .where(eq(apiKeys.id, keyId))
      .returning();
    if (!updated) return false;

    await insertAuditLog(tx, {
      actor,
      action: "apikey.revoked",
      category: "security",
      resource: `${updated.name} (${updated.prefix})`,
      severity: "critical",
      details: "Revoked active API credential immediately.",
    });

    return true;
  });
}

