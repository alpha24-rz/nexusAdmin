import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createApiKeyTx,
  getSettingsSnapshot,
  revokeApiKeyTx,
  updateFeatureFlagTx,
  updateSecuritySettingsTx,
} from "@/db/repository";
import { requirePermission } from "@/lib/auth";

const settingsActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("update_flag"),
    flagId: z.string().min(1),
    enabled: z.boolean().optional(),
    rolloutPct: z.number().min(0).max(100).optional(),
  }),
  z.object({
    type: z.literal("update_security"),
    enforceSso: z.boolean().optional(),
    requireAdminMfa: z.boolean().optional(),
    ipAllowlistEnabled: z.boolean().optional(),
    webhookSigningEnabled: z.boolean().optional(),
    sessionTimeoutHours: z.number().min(1).max(168).optional(),
  }),
  z.object({
    type: z.literal("create_api_key"),
    name: z.string().trim().min(3).max(60),
    scopes: z.array(z.string().min(2)).min(1),
  }),
  z.object({
    type: z.literal("revoke_api_key"),
    keyId: z.string().min(1),
  }),
]);

export async function GET() {
  const auth = await requirePermission("settings:read", "/api/settings");
  if (!auth.ok) return auth.response;

  const snapshot = await getSettingsSnapshot();
  return NextResponse.json(snapshot);
}

export async function PATCH(request: NextRequest) {
  const auth = await requirePermission("settings:manage", "/api/settings");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = settingsActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Invalid settings mutation",
        },
        { status: 400 }
      );
    }

    const action = parsed.data;

    if (action.type === "update_flag") {
      const updatedFlag = await updateFeatureFlagTx(
        action.flagId,
        { enabled: action.enabled, rolloutPct: action.rolloutPct },
        auth.session
      );
      if (!updatedFlag) {
        return NextResponse.json(
          { error: "Feature flag not found" },
          { status: 404 }
        );
      }
      return NextResponse.json(await getSettingsSnapshot());
    }

    if (action.type === "update_security") {
      await updateSecuritySettingsTx(action, auth.session);
      return NextResponse.json(await getSettingsSnapshot());
    }

    if (action.type === "create_api_key") {
      const rawSecret = `nxa_live_${crypto.randomBytes(16).toString("hex")}`;
      const prefix = `${rawSecret.slice(0, 13)}…${rawSecret.slice(-4)}`;

      await createApiKeyTx(
        {
          name: action.name,
          scopes: action.scopes,
          rawSecret,
          prefix,
        },
        auth.session
      );

      const snapshot = await getSettingsSnapshot();
      return NextResponse.json(
        {
          secretToken: rawSecret,
          ...snapshot,
        },
        { status: 201 }
      );
    }

    if (action.type === "revoke_api_key") {
      const found = await revokeApiKeyTx(action.keyId, auth.session);
      if (!found) {
        return NextResponse.json(
          { error: "API key not found" },
          { status: 404 }
        );
      }
      return NextResponse.json(await getSettingsSnapshot());
    }

    return NextResponse.json({ error: "Unhandled action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
}
