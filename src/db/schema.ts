import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { Permission } from "@/types/nexus";

export const roleIdEnum = pgEnum("role_id", [
  "super_admin",
  "admin",
  "analyst",
  "viewer",
]);

export const userStatusEnum = pgEnum("user_status", [
  "active",
  "invited",
  "suspended",
]);

export const planTierEnum = pgEnum("plan_tier", [
  "Enterprise",
  "Growth",
  "Starter",
]);

export const accountTrendEnum = pgEnum("account_trend", [
  "expanding",
  "stable",
  "at_risk",
]);

export const billingPlanEnum = pgEnum("billing_plan", [
  "starter",
  "growth",
  "enterprise",
]);

export const billingCycleEnum = pgEnum("billing_cycle", [
  "monthly",
  "annual",
]);

export const invoiceStatusEnum = pgEnum("invoice_status", [
  "paid",
  "open",
  "void",
]);

export const flagEnvironmentEnum = pgEnum("flag_environment", [
  "production",
  "staging",
]);

export const apiKeyStatusEnum = pgEnum("api_key_status", [
  "active",
  "revoked",
]);

export const auditSeverityEnum = pgEnum("audit_severity", [
  "info",
  "warning",
  "critical",
]);

export const auditCategoryEnum = pgEnum("audit_category", [
  "auth",
  "users",
  "rbac",
  "billing",
  "security",
  "analytics",
]);

export const roles = pgTable("roles", {
  id: roleIdEnum("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  badgeColor: text("badge_color").notNull(),
  locked: boolean("locked").notNull().default(false),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: roleIdEnum("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permission: text("permission").$type<Permission>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roleId, table.permission] }),
    index("idx_role_permissions_role_id").on(table.roleId),
  ]
);

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull().default(""),
    roleId: roleIdEnum("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    department: text("department").notNull(),
    title: text("title").notNull(),
    status: userStatusEnum("status").notNull().default("active"),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    region: text("region").notNull().default("North America"),
    avatarInitials: text("avatar_initials").notNull(),
    avatarColor: text("avatar_color").notNull(),
  },
  (table) => [
    index("idx_users_role_id").on(table.roleId),
    index("idx_users_status").on(table.status),
    index("idx_users_created_at").on(table.createdAt),
  ]
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    timestamp: timestamp("timestamp", { withTimezone: true })
      .notNull()
      .defaultNow(),
    actorId: text("actor_id").notNull(),
    actorName: text("actor_name").notNull(),
    actorEmail: text("actor_email").notNull(),
    actorRole: roleIdEnum("actor_role").notNull(),
    action: text("action").notNull(),
    category: auditCategoryEnum("category").notNull(),
    resource: text("resource").notNull(),
    severity: auditSeverityEnum("severity").notNull().default("info"),
    ipAddress: text("ip_address").notNull(),
    details: text("details").notNull(),
  },
  (table) => [
    index("idx_audit_logs_timestamp").on(table.timestamp),
    index("idx_audit_logs_category_ts").on(table.category, table.timestamp),
    index("idx_audit_logs_severity_ts").on(table.severity, table.timestamp),
    index("idx_audit_logs_action").on(table.action),
  ]
);

export const billingState = pgTable("billing_state", {
  id: text("id").primaryKey().default("default"),
  currentPlanId: billingPlanEnum("current_plan_id").notNull(),
  billingCycle: billingCycleEnum("billing_cycle").notNull(),
  nextBillingDate: text("next_billing_date").notNull(),
  cardBrand: text("card_brand").notNull(),
  cardLast4: text("card_last4").notNull(),
  billingEmail: text("billing_email").notNull(),
  apiEventsUsed: integer("api_events_used").notNull(),
  apiEventsLimit: integer("api_events_limit").notNull(),
  seatsUsed: integer("seats_used").notNull(),
  seatsLimit: integer("seats_limit").notNull(),
  storageGbUsed: integer("storage_gb_used").notNull(),
  storageGbLimit: integer("storage_gb_limit").notNull(),
  retentionDays: integer("retention_days").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const invoices = pgTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    number: text("number").notNull().unique(),
    date: text("date").notNull(),
    dueDate: text("due_date").notNull(),
    amount: integer("amount").notNull(),
    status: invoiceStatusEnum("status").notNull(),
    plan: text("plan").notNull(),
    period: text("period").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_invoices_date").on(table.date)]
);

export const featureFlags = pgTable("feature_flags", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  rolloutPct: integer("rollout_pct").notNull().default(0),
  environment: flagEnvironmentEnum("environment").notNull().default("staging"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const apiKeys = pgTable(
  "api_keys",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    status: apiKeyStatusEnum("status").notNull().default("active"),
  },
  (table) => [
    index("idx_api_keys_status_created").on(table.status, table.createdAt),
  ]
);

export const securitySettings = pgTable("security_settings", {
  id: text("id").primaryKey().default("default"),
  enforceSso: boolean("enforce_sso").notNull().default(true),
  requireAdminMfa: boolean("require_admin_mfa").notNull().default(true),
  ipAllowlistEnabled: boolean("ip_allowlist_enabled").notNull().default(false),
  allowedCidrs: jsonb("allowed_cidrs").$type<string[]>().notNull(),
  sessionTimeoutHours: integer("session_timeout_hours").notNull().default(24),
  webhookSigningEnabled: boolean("webhook_signing_enabled")
    .notNull()
    .default(true),
  auditRetentionDays: integer("audit_retention_days").notNull().default(365),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const monthlyMetrics = pgTable("monthly_metrics", {
  month: text("month").primaryKey(),
  label: text("label").notNull(),
  mrr: integer("mrr").notNull(),
  arr: integer("arr").notNull(),
  newMrr: integer("new_mrr").notNull(),
  expansionMrr: integer("expansion_mrr").notNull(),
  contractionMrr: integer("contraction_mrr").notNull(),
  churnedMrr: integer("churned_mrr").notNull(),
  activeOrgs: integer("active_orgs").notNull(),
  activeUsers: integer("active_users").notNull(),
  churnRate: doublePrecision("churn_rate").notNull(),
  nrr: doublePrecision("nrr").notNull(),
  cac: integer("cac").notNull(),
  arpa: integer("arpa").notNull(),
  apiCallsMillions: doublePrecision("api_calls_millions").notNull(),
  p95LatencyMs: integer("p95_latency_ms").notNull(),
});

export const monthlyPlanMetrics = pgTable(
  "monthly_plan_metrics",
  {
    month: text("month")
      .notNull()
      .references(() => monthlyMetrics.month, { onDelete: "cascade" }),
    planTier: planTierEnum("plan_tier").notNull(),
    mrr: integer("mrr").notNull(),
    orgs: integer("orgs").notNull(),
  },
  (table) => [primaryKey({ columns: [table.month, table.planTier] })]
);

export const cohorts = pgTable("cohorts", {
  cohort: text("cohort").primaryKey(),
  sortOrder: integer("sort_order").notNull(),
  size: integer("size").notNull(),
  retention: jsonb("retention").$type<(number | null)[]>().notNull(),
});

export const channels = pgTable("channels", {
  channel: text("channel").primaryKey(),
  sortOrder: integer("sort_order").notNull(),
  signups: integer("signups").notNull(),
  conversions: integer("conversions").notNull(),
  conversionRate: doublePrecision("conversion_rate").notNull(),
  cac: integer("cac").notNull(),
  mrrAdded: integer("mrr_added").notNull(),
  roiMultiple: doublePrecision("roi_multiple").notNull(),
});

export const regions = pgTable("regions", {
  code: text("code").primaryKey(),
  sortOrder: integer("sort_order").notNull(),
  region: text("region").notNull(),
  mrr: integer("mrr").notNull(),
  orgs: integer("orgs").notNull(),
  growthPct: doublePrecision("growth_pct").notNull(),
  sharePct: doublePrecision("share_pct").notNull(),
});

export const enterpriseAccounts = pgTable(
  "enterprise_accounts",
  {
    id: text("id").primaryKey(),
    company: text("company").notNull(),
    industry: text("industry").notNull(),
    plan: planTierEnum("plan").notNull(),
    mrr: integer("mrr").notNull(),
    seatsUsed: integer("seats_used").notNull(),
    seatsTotal: integer("seats_total").notNull(),
    healthScore: integer("health_score").notNull(),
    trend: accountTrendEnum("trend").notNull(),
    renewalDate: text("renewal_date").notNull(),
    owner: text("owner").notNull(),
  },
  (table) => [
    index("idx_accounts_plan").on(table.plan),
    index("idx_accounts_trend_health").on(table.trend, table.healthScore),
  ]
);

