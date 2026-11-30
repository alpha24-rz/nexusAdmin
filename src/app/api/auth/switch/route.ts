import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  findActiveUserByRole,
  findUserById,
  getRolesMap,
  recordImpersonationDeniedTx,
  recordImpersonationEndedTx,
  recordImpersonationStartedTx,
} from "@/db/repository";
import {
  buildSessionUser,
  getCurrentSession,
  getDemoPersonas,
  isDemoPersonaLoginEnabled,
  setSessionCookie,
} from "@/lib/auth";

const switchSchema = z.object({
  userId: z.string().min(1).optional(),
  role: z.enum(["super_admin", "admin", "analyst", "viewer"]).optional(),
  revert: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = switchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid View As request" },
        { status: 400 }
      );
    }

    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required", code: "UNAUTHENTICATED" },
        { status: 401 }
      );
    }

    // Resolve the REAL authenticated identity from the server-verified cookie
    const realActorId = session.impersonatedBy?.id ?? session.id;
    const realActor = await findUserById(realActorId);

    // Strict Zero-Trust enforcement: ONLY an active Super Admin may impersonate or revert
    if (
      !realActor ||
      realActor.status !== "active" ||
      realActor.role !== "super_admin"
    ) {
      const requested =
        parsed.data.role || parsed.data.userId || (parsed.data.revert ? "revert" : "unknown");
      await recordImpersonationDeniedTx(session, requested);
      return NextResponse.json(
        {
          error:
            "Only an active Super Admin can use View As role impersonation.",
          code: "FORBIDDEN",
          requiredPermission: "roles:manage",
          currentRole: session.role,
        },
        { status: 403 }
      );
    }

    const isRevertRequest =
      Boolean(parsed.data.revert) ||
      parsed.data.userId === realActor.id ||
      parsed.data.role === "super_admin";

    const [roles, allPersonas] = await Promise.all([
      getRolesMap(),
      getDemoPersonas(),
    ]);
    const demoLoginEnabled = isDemoPersonaLoginEnabled();

    if (isRevertRequest) {
      const restoredSession = await buildSessionUser(realActor.id);
      if (!restoredSession) {
        return NextResponse.json(
          { error: "Failed to restore Super Admin session" },
          { status: 500 }
        );
      }

      if (session.impersonatedBy) {
        await recordImpersonationEndedTx(realActor, session);
      }

      const response = NextResponse.json({
        authenticated: true,
        user: restoredSession,
        personas: allPersonas,
        demoPersonas: demoLoginEnabled ? allPersonas : [],
        demoLoginEnabled,
        roles,
      });
      setSessionCookie(response, realActor.id);
      return response;
    }

    const candidate = parsed.data.userId
      ? await findUserById(parsed.data.userId)
      : parsed.data.role
      ? await findActiveUserByRole(parsed.data.role)
      : null;

    const targetUser =
      candidate && candidate.status === "active" ? candidate : null;

    if (!targetUser) {
      return NextResponse.json(
        { error: "Target account not available for View As" },
        { status: 404 }
      );
    }

    const nextSession = await buildSessionUser(targetUser.id, realActor.id);
    if (!nextSession) {
      return NextResponse.json(
        { error: "Failed to initialize impersonation session" },
        { status: 500 }
      );
    }

    await recordImpersonationStartedTx(
      realActor,
      nextSession,
      roles[nextSession.role]?.name ?? nextSession.role
    );

    const response = NextResponse.json({
      authenticated: true,
      user: nextSession,
      personas: allPersonas,
      demoPersonas: demoLoginEnabled ? allPersonas : [],
      demoLoginEnabled,
      roles,
    });
    setSessionCookie(response, targetUser.id, realActor.id);
    return response;
  } catch {
    return NextResponse.json(
      { error: "Malformed request body" },
      { status: 400 }
    );
  }
}
