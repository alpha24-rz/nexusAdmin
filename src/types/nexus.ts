export type RoleId = "super_admin" | "admin" | "analyst" | "viewer";

export type Permission =
  | "analytics:read"
  | "analytics:export"
  | "revenue:read"
  | "revenue:forecast"
  | "users:read"
  | "users:invite"
  | "users:manage"
  | "users:delete"
  | "roles:read"
  | "roles:manage"
  | "billing:read"
  | "billing:manage"
  | "audit:read"
  | "audit:export"
  | "settings:read"
  | "settings:manage";

export type UserStatus = "active" | "invited" | "suspended";

export type PlanTier = "Enterprise" | "Growth" | "Starter";

export interface TeamUser {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  department: string;
  title: string;
  status: UserStatus;
  mfaEnabled: boolean;
  lastActiveAt: string;
  createdAt: string;
  region: string;
  avatarInitials: string;
  avatarColor: string;
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  description: string;
  badgeColor: string;
  permissions: Permission[];
  locked?: boolean;
}

export interface MonthlyMetric {
  month: string;
  label: string;
  mrr: number;
  arr: number;
  newMrr: number;
  expansionMrr: number;
  contractionMrr: number;
  churnedMrr: number;
  activeOrgs: number;
  activeUsers: number;
  churnRate: number;
  nrr: number;
  cac: number;
  arpa: number;
  apiCallsMillions: number;
  p95LatencyMs: number;
  byPlan: Record<PlanTier, { mrr: number; orgs: number }>;
}

export interface CohortRow {
  cohort: string;
  size: number;
  retention: (number | null)[];
}

export interface ChannelMetric {
  channel: string;
  signups: number;
  conversions: number;
  conversionRate: number;
  cac: number;
  mrrAdded: number;
  roiMultiple: number;
}

export interface RegionMetric {
  region: string;
  code: string;
  mrr: number;
  orgs: number;
  growthPct: number;
  sharePct: number;
}

export interface EnterpriseAccount {
  id: string;
  company: string;
  industry: string;
  plan: PlanTier;
  mrr: number;
  seatsUsed: number;
  seatsTotal: number;
  healthScore: number;
  trend: "expanding" | "stable" | "at_risk";
  renewalDate: string;
  owner: string;
}

export interface InvoiceRecord {
  id: string;
  number: string;
  date: string;
  dueDate: string;
  amount: number;
  status: "paid" | "open" | "void";
  plan: string;
  period: string;
}

export interface BillingState {
  currentPlanId: "starter" | "growth" | "enterprise";
  billingCycle: "monthly" | "annual";
  nextBillingDate: string;
  cardBrand: string;
  cardLast4: string;
  billingEmail: string;
  usage: {
    apiEventsUsed: number;
    apiEventsLimit: number;
    seatsUsed: number;
    seatsLimit: number;
    storageGbUsed: number;
    storageGbLimit: number;
    retentionDays: number;
  };
  invoices: InvoiceRecord[];
}

export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPct: number;
  environment: "production" | "staging";
  updatedAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdBy: string;
  createdAt: string;
  lastUsedAt: string | null;
  status: "active" | "revoked";
}

export interface SecuritySettings {
  enforceSso: boolean;
  requireAdminMfa: boolean;
  ipAllowlistEnabled: boolean;
  allowedCidrs: string[];
  sessionTimeoutHours: number;
  webhookSigningEnabled: boolean;
  auditRetentionDays: number;
}

export type AuditSeverity = "info" | "warning" | "critical";
export type AuditCategory =
  | "auth"
  | "users"
  | "rbac"
  | "billing"
  | "security"
  | "analytics";

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: RoleId;
  action: string;
  category: AuditCategory;
  resource: string;
  severity: AuditSeverity;
  ipAddress: string;
  details: string;
}

export interface SessionActor {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  roleName: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: RoleId;
  title: string;
  department: string;
  avatarInitials: string;
  avatarColor: string;
  permissions: Permission[];
  impersonatedBy?: SessionActor | null;
  canImpersonate: boolean;
}

export interface NexusStoreData {
  users: TeamUser[];
  roles: Record<RoleId, RoleDefinition>;
  monthlyMetrics: MonthlyMetric[];
  cohorts: CohortRow[];
  channels: ChannelMetric[];
  regions: RegionMetric[];
  accounts: EnterpriseAccount[];
  billing: BillingState;
  featureFlags: FeatureFlag[];
  apiKeys: ApiKeyRecord[];
  security: SecuritySettings;
  auditLogs: AuditLogEntry[];
}

