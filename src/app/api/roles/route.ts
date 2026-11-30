import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getRoleMemberCounts,
  getRolesMap,
  updateRolePermissionsTx,
} from "@/db/repository";
import { requirePermission } from "@/lib/auth";
import { ALL_PERMISSIONS, ROLE_ORDER } from "@/lib/rbac";
import type { Permission } from "@/types/nexus";

const validPermissionSet = new Set<string>(ALL_PERMISSIONS.map((p) => p.id));

const updateRoleSchema = z.object({
  roleId: z.enum(["super_admin", "admin", "analyst", "viewer"]),
  permissions: z.array(z.string()),
});

export async function GET() {
  const auth = await requirePermission("roles:read", "/api/roles");
  if (!auth.ok) return auth.response;

  const [rolesMap, memberCounts] = await Promise.all([
    getRolesMap(),
    getRoleMemberCounts(),
  ]);

  return NextResponse.json({
    roles: ROLE_ORDER.map((id) => rolesMap[id]),
    permissions: ALL_PERMISSIONS,
    memberCounts,
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requirePermission("roles:manage", "/api/roles");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = updateRoleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid RBAC update payload" },
        { status: 400 }
      );
    }

    const { roleId, permissions } = parsed.data;
    if (roleId === "super_admin") {
      return NextResponse.json(
        {
          error:
            "Super Admin entitlements are locked to prevent administrative lockout.",
        },
        { status: 400 }
      );
    }

    const sanitized = Array.from(
      new Set(
        permissions.filter((p): p is Permission => validPermissionSet.has(p))
      )
    );

    const updated = await updateRolePermissionsTx(
      roleId,
      sanitized,
      auth.session
    );

    return NextResponse.json({ role: updated });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
