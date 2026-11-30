import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  countActiveSuperAdmins,
  deleteUserTx,
  findUserById,
  updateUserTx,
} from "@/db/repository";
import { requirePermission } from "@/lib/auth";
import { canAssignRole } from "@/lib/rbac";

const patchUserSchema = z.object({
  role: z.enum(["super_admin", "admin", "analyst", "viewer"]).optional(),
  status: z.enum(["active", "invited", "suspended"]).optional(),
  mfaEnabled: z.boolean().optional(),
  department: z.string().trim().min(2).max(50).optional(),
  title: z.string().trim().min(2).max(80).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePermission("users:manage", "/api/users/[id]");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update fields" },
        { status: 400 }
      );
    }

    const target = await findUserById(id);
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (
      target.role === "super_admin" &&
      auth.session.role !== "super_admin"
    ) {
      return NextResponse.json(
        { error: "Only a Super Admin can modify another Super Admin account." },
        { status: 403 }
      );
    }

    if (parsed.data.role && !canAssignRole(auth.session.role, parsed.data.role)) {
      return NextResponse.json(
        {
          error: `Your role (${auth.session.role}) cannot assign the ${parsed.data.role} role.`,
        },
        { status: 403 }
      );
    }

    if (target.id === auth.session.id && parsed.data.status === "suspended") {
      return NextResponse.json(
        { error: "You cannot suspend your own active session." },
        { status: 400 }
      );
    }

    if (
      target.id === auth.session.id &&
      parsed.data.role &&
      parsed.data.role !== target.role
    ) {
      return NextResponse.json(
        { error: "You cannot change your own active role." },
        { status: 400 }
      );
    }

    const demotingSuperAdmin =
      target.role === "super_admin" &&
      parsed.data.role !== undefined &&
      parsed.data.role !== "super_admin";
    const deactivatingSuperAdmin =
      target.role === "super_admin" &&
      target.status === "active" &&
      parsed.data.status !== undefined &&
      parsed.data.status !== "active";

    if (demotingSuperAdmin || deactivatingSuperAdmin) {
      const activeSuperAdmins = await countActiveSuperAdmins();
      if (activeSuperAdmins <= 1) {
        return NextResponse.json(
          {
            error:
              "Cannot demote or suspend the last active Super Admin to prevent administrative lockout.",
          },
          { status: 400 }
        );
      }
    }

    const updated = await updateUserTx(id, parsed.data, auth.session);
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requirePermission("users:delete", "/api/users/[id]");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (id === auth.session.id) {
    return NextResponse.json(
      { error: "You cannot delete your own active account." },
      { status: 400 }
    );
  }

  const target = await findUserById(id);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (target.role === "super_admin" && auth.session.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only a Super Admin can delete another Super Admin." },
      { status: 403 }
    );
  }

  if (target.role === "super_admin" && target.status === "active") {
    const activeSuperAdmins = await countActiveSuperAdmins();
    if (activeSuperAdmins <= 1) {
      return NextResponse.json(
        {
          error:
            "Cannot delete the last active Super Admin to prevent administrative lockout.",
        },
        { status: 400 }
      );
    }
  }

  await deleteUserTx(id, auth.session);
  return NextResponse.json({ deleted: true, id });
}
