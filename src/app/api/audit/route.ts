import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAuditLogsWithCounts,
  recordCustomAuditExportTx,
} from "@/db/repository";
import { getCurrentSession, requirePermission } from "@/lib/auth";

const logExportSchema = z.object({
  resource: z.string().min(2).max(120),
  category: z.enum(["analytics", "audit", "users", "billing"]).default("analytics"),
  details: z.string().min(2).max(300),
});

export async function GET(request: NextRequest) {
  const auth = await requirePermission("audit:read", "/api/audit");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") || "";
  const category = searchParams.get("category") || "all";
  const severity = searchParams.get("severity") || "all";

  const result = await getAuditLogsWithCounts({ query, category, severity });
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = logExportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid audit event payload" },
        { status: 400 }
      );
    }

    const entry = await recordCustomAuditExportTx(session, parsed.data);
    return NextResponse.json({ entry }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
