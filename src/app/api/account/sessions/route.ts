import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUser } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";
import { emitRealtime } from "@/lib/realtime-bus";
import {
  clearInactiveUserSessions,
  getUserSession,
  listUserSessions,
  maskIpAddress,
  normalizeIpAddress,
  parseDeviceInfo,
  resolveRequestLocation,
  reverseGeocodeCoordinates,
  revokeAllOtherUserSessions,
  saveUserSession,
  updateUserSessionStatus,
  type LocationSource,
  type UserSessionRecord,
} from "@/lib/security/sessions";

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{16,64}$/;

const registerSessionSchema = z.object({
  sessionId: z.string().regex(SESSION_ID_RE, "Invalid session identifier."),
  isPwa: z.boolean().optional(),
  modelHint: z.string().trim().max(48).optional(),
  refreshLocation: z.boolean().optional(),
  coordinates: z
    .object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(10000000).optional(),
    })
    .optional(),
});

const deleteSessionSchema = z.union([
  z.object({
    sessionId: z.string().regex(SESSION_ID_RE, "Invalid session identifier."),
    selfLogout: z.boolean().optional(),
  }),
  z.object({
    revokeAllOthers: z.literal(true),
    currentSessionId: z.string().regex(SESSION_ID_RE, "Invalid current session identifier."),
  }),
  z.object({
    clearHistory: z.literal(true),
  }),
]);

function resolveLoginMethod(signInProvider: unknown): string {
  const p = String(signInProvider || "").toLowerCase();
  if (p === "google.com") return "Google";
  if (p === "password") return "Email & Password";
  if (p === "custom") return "Verified OTP";
  return "Account Sign-In";
}

/**
 * GET /api/account/sessions
 * Returns the authenticated user's active devices and recent login history.
 * Optional `?checkSessionId=<id>` verifies whether the caller's device was remotely logged out.
 */
export async function GET(req: NextRequest) {
  const caller = await verifyUser(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const checkSessionId = req.nextUrl.searchParams.get("checkSessionId")?.trim();
    if (checkSessionId && SESSION_ID_RE.test(checkSessionId)) {
      const current = await getUserSession(caller.uid, checkSessionId);
      if (current?.status === "revoked") {
        return NextResponse.json(
          {
            error: "You have been logged out from another device.",
            code: "SESSION_REVOKED",
            revoked: true,
          },
          { status: 401 }
        );
      }
      if (req.nextUrl.searchParams.get("onlyCheck") === "1") {
        return NextResponse.json({
          ok: true,
          status: current?.status || "unknown",
        });
      }
    }

    const sessions = await listUserSessions(caller.uid);
    return NextResponse.json({ sessions });
  } catch (err: any) {
    console.error("[Sessions GET] Error:", err?.message);
    return NextResponse.json({ error: "Failed to load login activity." }, { status: 500 });
  }
}

/**
 * POST /api/account/sessions
 * Registers a device login or updates its heartbeat (`lastActiveAt` + location).
 * Strictly rejects any session previously marked `revoked` with HTTP 401 `SESSION_REVOKED`.
 */
export async function POST(req: NextRequest) {
  const caller = await verifyUser(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req);

  const rl = await checkRateLimit({
    bucket: "account_sessions_heartbeat",
    identifier: caller.uid,
    limit: 90,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many session requests." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = registerSessionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid session payload." },
        { status: 400 }
      );
    }

    const { sessionId, isPwa, modelHint, coordinates, refreshLocation } = parsed.data;
    const existing = await getUserSession(caller.uid, sessionId);

    // CRITICAL: A remotely logged-out session can NEVER reactivate itself!
    if (existing?.status === "revoked") {
      return NextResponse.json(
        {
          error: "You have been logged out from another device.",
          code: "SESSION_REVOKED",
          revoked: true,
        },
        { status: 401 }
      );
    }

    const userAgent = req.headers.get("user-agent") || "";
    const deviceInfo = parseDeviceInfo(userAgent, { isPwa: Boolean(isPwa), modelHint });
    const now = new Date().toISOString();
    const fullIp = normalizeIpAddress(ip) || existing?.ipAddress || "";
    const ipChanged = Boolean(fullIp && existing?.ipAddress && existing.ipAddress !== fullIp);

    let resolvedLocation = existing?.location || "Unknown Location";
    let resolvedCity = existing?.city || "";
    let resolvedCountry = existing?.country || "";
    let resolvedSource: LocationSource = existing?.locationSource === "gps" ? "gps" : "ip";
    let resolvedIsp = existing?.isp || "";

    // Priority 1: Exact browser GPS / Wi-Fi coordinates (only when genuinely accurate —
    // rejects coarse >5km desktop/Windows IP-triangulated guesses that can point to wrong districts!)
    const maxTrustedAccuracyMeters = deviceInfo.deviceType === "desktop" ? 5000 : 10000;
    const hasAccurateCoords =
      Boolean(coordinates) &&
      (coordinates!.accuracy === undefined || coordinates!.accuracy <= maxTrustedAccuracyMeters);

    if (hasAccurateCoords && coordinates) {
      const gpsGeo = await reverseGeocodeCoordinates(coordinates.lat, coordinates.lon);
      if (gpsGeo) {
        resolvedLocation = gpsGeo.location;
        resolvedCity = gpsGeo.city;
        resolvedCountry = gpsGeo.country;
        resolvedSource = "gps";
      }
      if (!resolvedIsp && fullIp) {
        const ipInfo = await resolveRequestLocation(req, fullIp);
        if (ipInfo.isp) resolvedIsp = ipInfo.isp;
      }
    } else {
      // Priority 2: Re-resolve live IP geo if new session, IP changed, inaccurate desktop coords, or forced refresh
      const needsIpRefresh =
        !existing ||
        Boolean(refreshLocation) ||
        Boolean(coordinates && !hasAccurateCoords) ||
        ipChanged ||
        !existing.ipAddress ||
        (existing.locationSource !== "gps" &&
          (!existing.location ||
            existing.location === "Unknown Location" ||
            existing.location === "Local Network" ||
            !existing.locationSource));

      if (needsIpRefresh) {
        const ipGeo = await resolveRequestLocation(req, fullIp);
        if (
          existing?.locationSource !== "gps" ||
          ipChanged ||
          Boolean(coordinates && !hasAccurateCoords)
        ) {
          resolvedLocation = ipGeo.location || resolvedLocation;
          resolvedCity = ipGeo.city || resolvedCity;
          resolvedCountry = ipGeo.country || resolvedCountry;
          resolvedSource = "ip";
        }
        if (ipGeo.isp) resolvedIsp = ipGeo.isp;
      }
    }

    const isNewSession = !existing || existing.status === "logged_out";
    const record: UserSessionRecord = {
      id: `${caller.uid}_${sessionId}`,
      sessionId,
      uid: caller.uid,
      deviceType: deviceInfo.deviceType,
      deviceName: deviceInfo.deviceName,
      os: deviceInfo.os,
      browser: deviceInfo.browser,
      isPwa: Boolean(isPwa),
      location: resolvedLocation,
      city: resolvedCity,
      country: resolvedCountry,
      locationSource: resolvedSource,
      isp: resolvedIsp,
      ipAddress: fullIp,
      ipMasked: maskIpAddress(fullIp) || existing?.ipMasked || "",
      loginMethod:
        existing?.loginMethod && !isNewSession
          ? existing.loginMethod
          : resolveLoginMethod(caller.firebase?.sign_in_provider),
      status: "active",
      createdAt: isNewSession ? now : existing.createdAt,
      lastActiveAt: now,
      revokedAt: null,
      loggedOutAt: null,
    };

    await saveUserSession(record);

    if (isNewSession || coordinates) {
      emitRealtime("sessions");
    }

    return NextResponse.json({ ok: true, session: record });
  } catch (err: any) {
    console.error("[Sessions POST] Error:", err?.message);
    return NextResponse.json({ error: "Failed to sync device session." }, { status: 500 });
  }
}

/**
 * DELETE /api/account/sessions
 * Supports:
 *  - Remote logout of a single device (`{ sessionId }`)
 *  - Self logout (`{ sessionId, selfLogout: true }`)
 *  - Log out all other active devices (`{ revokeAllOthers: true, currentSessionId }`)
 *  - Clear inactive history (`{ clearHistory: true }`)
 */
export async function DELETE(req: NextRequest) {
  const caller = await verifyUser(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req);

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = deleteSessionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid session logout request." },
        { status: 400 }
      );
    }

    const body = parsed.data;

    if ("clearHistory" in body) {
      const removed = await clearInactiveUserSessions(caller.uid);
      emitRealtime("sessions");
      return NextResponse.json({ success: true, removed });
    }

    if ("revokeAllOthers" in body) {
      const revokedCount = await revokeAllOtherUserSessions(caller.uid, body.currentSessionId);
      await logSecurityEvent({
        action: "auth.sessions_revoked_all_others",
        severity: "info",
        actorUid: caller.uid,
        actorEmail: caller.email,
        ip,
        outcome: "allowed",
        metadata: { revokedCount },
      });
      emitRealtime("sessions");
      return NextResponse.json({ success: true, revokedCount });
    }

    // Single session revoke or self-logout (strictly scoped to caller.uid — never cross-user!)
    const target = await getUserSession(caller.uid, body.sessionId);
    if (!target) {
      await logSecurityEvent({
        action: "auth.session_revoke",
        severity: "warn",
        actorUid: caller.uid,
        actorEmail: caller.email,
        targetType: "session",
        targetId: body.sessionId,
        ip,
        outcome: "denied",
        reason: "Session not found or does not belong to caller",
      });
      return NextResponse.json({ error: "Device session not found." }, { status: 404 });
    }

    const nextStatus = body.selfLogout ? "logged_out" : "revoked";
    const updated = await updateUserSessionStatus(caller.uid, body.sessionId, nextStatus);

    if (!body.selfLogout) {
      await logSecurityEvent({
        action: "auth.session_revoked",
        severity: "info",
        actorUid: caller.uid,
        actorEmail: caller.email,
        targetType: "session",
        targetId: body.sessionId,
        ip,
        outcome: "allowed",
        metadata: { deviceName: target.deviceName, location: target.location },
      });
    }

    emitRealtime("sessions");
    return NextResponse.json({ success: true, session: updated });
  } catch (err: any) {
    console.error("[Sessions DELETE] Error:", err?.message);
    return NextResponse.json({ error: "Failed to log out device." }, { status: 500 });
  }
}
