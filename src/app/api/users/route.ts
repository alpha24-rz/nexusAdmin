import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  findUserByEmail,
  getUsersWithSummary,
  inviteUserTx,
} from "@/db/repository";
import { requirePermission } from "@/lib/auth";
import { canAssignRole } from "@/lib/rbac";

const inviteUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80),
  email: z.string().trim().email("Enter a valid corporate email"),
  role: z.enum(["super_admin", "admin", "analyst", "viewer"]),
  department: z.string().trim().min(2).max(50),
  title: z.string().trim().min(2).max(80),
  region: z.string().trim().min(2).max(40).default("North America"),
});

export async function GET(request: NextRequest) {
  const auth = await requirePermission("users:read", "/api/users");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") || "";
  const role = searchParams.get("role") || "all";
  const status = searchParams.get("status") || "all";

  const result = await getUsersWithSummary({ query, role, status });
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const auth = await requirePermission("users:invite", "/api/users");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = inviteUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid user details" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (!canAssignRole(auth.session.role, input.role)) {
      return NextResponse.json(
        {
          error: `Your role (${auth.session.role}) cannot provision ${input.role} accounts.`,
        },
        { status: 403 }
      );
    }

    const existing = await findUserByEmail(input.email);
    if (existing) {
      return NextResponse.json(
        { error: "A workspace member with that email already exists." },
        { status: 409 }
      );
    }

    const created = await inviteUserTx(input, auth.session);
    return NextResponse.json({ user: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
