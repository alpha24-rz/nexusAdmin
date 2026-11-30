import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  findUserById,
  getDemoPersonasFromDb,
  getRolePermissionsFromDb,
  getRolesMap,
  recordAccessDeniedTx,
} from "@/db/repository";
import { hasPermission } from "@/lib/rbac";
import type { Permission, SessionActor, SessionUser } from "@/types/nexus";

export const SESSION_COOKIE = "nexus_session";
export const LOGGED_OUT_COOKIE = "nexus_logged_out";

const DEFAULT_USER_ID = "usr_01";

const DEFAULT_DEV_SECRET = "nexus-admin-dev-secret-change-me-in-production";
let warnedWeakSecret = false;

function getSecret(): string {
  const configured = process.env.NEXUS_SESSION_SECRET?.trim();
  if (
    process.env.NODE_ENV === "production" &&
    !warnedWeakSecret &&
    (!configured || configured === DEFAULT_DEV_SECRET || configured.length < 32)
  ) {
    warnedWeakSecret = true;
    console.warn(
      "[NexusAdmin] NEXUS_SESSION_SECRET is missing or shorter than 32 characters in production. Set a strong random secret in your hosting environment."
    );
  }
  return configured || DEFAULT_DEV_SECRET;
}

/**
 * Controls whether unauthenticated first visits auto-enter the demo Super Admin account.
 * Disabled by default in production unless explicitly opted in via NEXUS_DEMO_AUTO_LOGIN=true.
 */
export function isDemoAutoLoginEnabled(): boolean {
  const raw = process.env.NEXUS_DEMO_AUTO_LOGIN?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/**
 * Controls whether /login shows one-click demo persona sign-in buttons (passwordless local demo).
 * Disabled by default in production unless explicitly opted in via NEXUS_ENABLE_DEMO_PERSONAS=true.
 */
export function isDemoPersonaLoginEnabled(): boolean {
  const raw = process.env.NEXUS_ENABLE_DEMO_PERSONAS?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function signSessionToken(userId: string, actorId?: string): string {
  const body: { uid: string; aid?: string; iat: number } = {
    uid: userId,
    iat: Date.now(),
  };
  if (actorId && actorId !== userId) {
    body.aid = actorId;
  }
  const payload = Buffer.from(JSON.stringify(body), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string
): { uid: string; aid?: string; iat: number } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as {
      uid?: string;
      aid?: string;
      iat?: number;
    };
    if (typeof parsed.uid === "string" && typeof parsed.iat === "number") {
      return {
        uid: parsed.uid,
        aid: typeof parsed.aid === "string" ? parsed.aid : undefined,
        iat: parsed.iat,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function buildSessionUser(
  userId: string,
  actorId?: string
): Promise<SessionUser | null> {
  const user = await findUserById(userId);
  if (!user || user.status === "suspended") return null;

  let impersonatedBy: SessionActor | null = null;

  if (actorId && actorId !== userId) {
    const actor = await findUserById(actorId);
    // Strict Zero-Trust check: impersonation is valid ONLY while the real actor
    // remains an active Super Admin in PostgreSQL.
    if (!actor || actor.status !== "active" || actor.role !== "super_admin") {
      return null;
    }
    const rolesMap = await getRolesMap();
    impersonatedBy = {
      id: actor.id,
      name: actor.name,
      email: actor.email,
      role: actor.role,
      roleName: rolesMap[actor.role]?.name ?? actor.role,
    };
  }

  const permissions = await getRolePermissionsFromDb(user.role);
  const canImpersonate =
    user.role === "super_admin" || impersonatedBy?.role === "super_admin";

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    title: user.title,
    department: user.department,
    avatarInitials: user.avatarInitials,
    avatarColor: user.avatarColor,
    permissions,
    impersonatedBy,
    canImpersonate,
  };
}

export async function getCurrentSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const loggedOut = cookieStore.get(LOGGED_OUT_COOKIE)?.value === "1";
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (token) {
    const verified = verifySessionToken(token);
    if (verified) {
      const user = await buildSessionUser(verified.uid, verified.aid);
      if (user) return user;
    }
  }

  if (loggedOut || !isDemoAutoLoginEnabled()) {
    return null;
  }

  // Local dev convenience only when NEXUS_DEMO_AUTO_LOGIN is enabled
  return buildSessionUser(DEFAULT_USER_ID);
}

export function setSessionCookie(
  response: NextResponse,
  userId: string,
  actorId?: string
): void {
  const token = signSessionToken(userId, actorId);
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  response.cookies.set(LOGGED_OUT_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(LOGGED_OUT_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function requirePermission(
  permission: Permission,
  resourceLabel?: string
): Promise<
  | { ok: true; session: SessionUser }
  | { ok: false; response: NextResponse }
> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required", code: "UNAUTHENTICATED" },
        { status: 401 }
      ),
    };
  }

  if (!hasPermission(session.permissions, permission)) {
    await recordAccessDeniedTx(session, permission, resourceLabel);

    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Insufficient permissions: requires "${permission}"`,
          code: "FORBIDDEN",
          requiredPermission: permission,
          currentRole: session.role,
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true, session };
}

export async function getDemoPersonas() {
  return getDemoPersonasFromDb();
}
