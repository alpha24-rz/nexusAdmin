import type { Permission, RoleDefinition, RoleId } from "@/types/nexus";

export interface PermissionMeta {
  id: Permission;
  label: string;
  domain: "Analytics" | "Revenue" | "Users" | "Access Control" | "Billing" | "Audit" | "Settings";
  description: string;
  sensitive?: boolean;
}

export const ALL_PERMISSIONS: PermissionMeta[] = [
  {
    id: "analytics:read",
    label: "View Analytics",
    domain: "Analytics",
    description: "Access executive KPIs, telemetry charts, and cohort retention matrices.",
  },
  {
    id: "analytics:export",
    label: "Export Reports",
    domain: "Analytics",
    description: "Download CSV/JSON snapshots of analytics and channel attribution data.",
  },
  {
    id: "revenue:read",
    label: "View Revenue & Cohorts",
    domain: "Revenue",
    description: "Inspect MRR waterfalls, expansion/churn movements, and account health.",
  },
  {
    id: "revenue:forecast",
    label: "Run Revenue Forecasts",
    domain: "Revenue",
    description: "Model ARR scenarios and adjust growth/churn forecast assumptions.",
  },
  {
    id: "users:read",
    label: "View User Directory",
    domain: "Users",
    description: "Browse workspace members, departments, MFA status, and role assignments.",
  },
  {
    id: "users:invite",
    label: "Invite Members",
    domain: "Users",
    description: "Send workspace invitations and provision new team seats.",
  },
  {
    id: "users:manage",
    label: "Manage Members",
    domain: "Users",
    description: "Change member roles, suspend/reactivate accounts, and edit metadata.",
    sensitive: true,
  },
  {
    id: "users:delete",
    label: "Remove Members",
    domain: "Users",
    description: "Permanently revoke access and delete member records from the workspace.",
    sensitive: true,
  },
  {
    id: "roles:read",
    label: "Inspect RBAC Matrix",
    domain: "Access Control",
    description: "View role definitions and permission policies across the platform.",
  },
  {
    id: "roles:manage",
    label: "Edit RBAC Policies",
    domain: "Access Control",
    description: "Grant or revoke role permissions in real time across the organization.",
    sensitive: true,
  },
  {
    id: "billing:read",
    label: "View Billing & Usage",
    domain: "Billing",
    description: "Inspect active subscriptions, metered usage quotas, and invoices.",
  },
  {
    id: "billing:manage",
    label: "Manage Subscriptions",
    domain: "Billing",
    description: "Upgrade/downgrade plans, modify billing cycles, and update payment details.",
    sensitive: true,
  },
  {
    id: "audit:read",
    label: "Read Audit Trail",
    domain: "Audit",
    description: "Inspect immutable security, RBAC, and administrative event logs.",
  },
  {
    id: "audit:export",
    label: "Export Audit Logs",
    domain: "Audit",
    description: "Export compliance-ready audit trails for SOC 2 and ISO 27001 reviews.",
    sensitive: true,
  },
  {
    id: "settings:read",
    label: "View Workspace Settings",
    domain: "Settings",
    description: "View feature flags, API key metadata, and SSO/MFA security posture.",
  },
  {
    id: "settings:manage",
    label: "Modify Settings & Keys",
    domain: "Settings",
    description: "Toggle feature flags, issue or revoke API keys, and enforce security policies.",
    sensitive: true,
  },
];

export const ROLE_ORDER: RoleId[] = ["super_admin", "admin", "analyst", "viewer"];

export const DEFAULT_ROLES: Record<RoleId, RoleDefinition> = {
  super_admin: {
    id: "super_admin",
    name: "Super Admin",
    description: "Unrestricted control over analytics, RBAC policies, billing, security, and API keys.",
    badgeColor: "indigo",
    locked: true,
    permissions: ALL_PERMISSIONS.map((p) => p.id),
  },
  admin: {
    id: "admin",
    name: "Org Admin",
    description: "Manages team members, inspects billing & audit logs, and operates feature flags.",
    badgeColor: "cyan",
    permissions: [
      "analytics:read",
      "analytics:export",
      "revenue:read",
      "revenue:forecast",
      "users:read",
      "users:invite",
      "users:manage",
      "roles:read",
      "billing:read",
      "audit:read",
      "settings:read",
      "settings:manage",
    ],
  },
  analyst: {
    id: "analyst",
    name: "Growth Analyst",
    description: "Deep access to revenue intelligence, cohorts, forecasting, and CSV exports.",
    badgeColor: "emerald",
    permissions: [
      "analytics:read",
      "analytics:export",
      "revenue:read",
      "revenue:forecast",
      "users:read",
    ],
  },
  viewer: {
    id: "viewer",
    name: "Executive Viewer",
    description: "Read-only access to high-level SaaS KPIs and executive revenue snapshots.",
    badgeColor: "slate",
    permissions: ["analytics:read", "revenue:read"],
  },
};

export function hasPermission(
  permissions: Permission[],
  required: Permission
): boolean {
  return permissions.includes(required);
}

export function hasAnyPermission(
  permissions: Permission[],
  required: Permission[]
): boolean {
  return required.some((perm) => permissions.includes(perm));
}

export function canAssignRole(actorRole: RoleId, targetRole: RoleId): boolean {
  if (actorRole === "super_admin") return true;
  if (actorRole === "admin") {
    return targetRole !== "super_admin";
  }
  return false;
}

export const ROUTE_PERMISSIONS: Record<string, Permission> = {
  "/": "analytics:read",
  "/analytics": "revenue:read",
  "/users": "users:read",
  "/roles": "roles:read",
  "/billing": "billing:read",
  "/audit": "audit:read",
  "/settings": "settings:read",
};

