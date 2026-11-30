import { getDb } from "@/db/index";
import {
  getAnalyticsDataset,
  getAuditLogsWithCounts,
  getBillingSnapshot,
  getRolePermissionsFromDb,
  getSettingsSnapshot,
  getUsersWithSummary,
  insertAuditLog,
} from "@/db/repository";
import { resetDatabase } from "@/db/seed";
import type {
  AuditCategory,
  AuditLogEntry,
  AuditSeverity,
  NexusStoreData,
  RoleId,
  SessionUser,
} from "@/types/nexus";

export async function getStoreSnapshot(): Promise<NexusStoreData> {
  const [analytics, usersData, billing, settings, auditData] = await Promise.all([
    getAnalyticsDataset(),
    getUsersWithSummary({}),
    getBillingSnapshot(),
    getSettingsSnapshot(),
    getAuditLogsWithCounts({ limit: 200 }),
  ]);

  return {
    users: usersData.users,
    roles: analytics.roles,
    monthlyMetrics: analytics.monthlyMetrics,
    cohorts: analytics.cohorts,
    channels: analytics.channels,
    regions: analytics.regions,
    accounts: analytics.accounts,
    billing,
    featureFlags: settings.featureFlags,
    apiKeys: settings.apiKeys,
    security: settings.security,
    auditLogs: auditData.logs,
  };
}

export async function resetStore(): Promise<NexusStoreData> {
  await resetDatabase();
  return getStoreSnapshot();
}

export async function appendAuditLog(input: {
  actor: Pick<SessionUser, "id" | "name" | "email" | "role">;
  action: string;
  category: AuditCategory;
  resource: string;
  severity?: AuditSeverity;
  details: string;
  ipAddress?: string;
}): Promise<AuditLogEntry> {
  const db = await getDb();
  return insertAuditLog(db, input);
}

export async function getRolePermissions(roleId: RoleId) {
  return getRolePermissionsFromDb(roleId);
}
