import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";
import {
  createPasswordAuthUser,
  getAuthUserByEmail,
  getAuthUserByUid,
  issueCustomAuthToken,
  runOtpDocTransaction,
  setPasswordOnExistingAuthUser,
  syncCompletedGoogleUser,
  verifySessionToken,
} from "@/lib/security/google-onboarding";

const completeSetupSchema = z
  .object({
    email: z.string().trim().email("Valid email is required").max(200),
    setupToken: z.string().min(32, "Invalid setup session").max(256),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .max(128, "Password must be at most 128 characters."),
    confirmPassword: z.string().optional(),
  })
  .refine(
    (data) => data.confirmPassword === undefined || data.password === data.confirmPassword,
    { message: "Passwords do not match.", path: ["confirmPassword"] }
  );

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  try {
    const ipLimit = await checkRateLimit({
      bucket: "google_complete_ip",
      identifier: ip,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = completeSetupSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password setup request." },
        { status: 400 }
      );
    }

    const cleanEmail = parsed.data.email.toLowerCase();
    const { setupToken, password } = parsed.data;

    const emailLimit = await checkRateLimit({
      bucket: "google_complete_email",
      identifier: cleanEmail,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many account setup attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
      );
    }

    // Atomically verify & consume the single-use setupToken inside a transaction
    const txOutcome = await runOtpDocTransaction(cleanEmail, async (ctx) => {
      const otpData = await ctx.get();
      if (!otpData) {
        return {
          ok: false as const,
          status: 400,
          error: "Password setup session not found or already used. Please sign in with Google again.",
        };
      }

      if (otpData.type !== "google_setup" || otpData.stage !== "password_setup") {
        return {
          ok: false as const,
          status: 400,
          error: "Please verify your Gmail OTP first before setting a password.",
        };
      }

      if (Date.now() > Number(otpData.setupExpiresAt || 0)) {
        ctx.delete();
        return {
          ok: false as const,
          status: 400,
          error: "Password setup session expired. Please verify with Google again.",
        };
      }

      if (!verifySessionToken(setupToken, otpData.setupTokenHash, "setup")) {
        return {
          ok: false as const,
          status: 403,
          error: "Invalid password setup session. Please sign in with Google again.",
        };
      }

      // Single-use consumption: delete the document immediately
      ctx.delete();
      return {
        ok: true as const,
        googleProfile: {
          name: String(otpData.googleProfile?.name || "").trim(),
          photoURL: String(otpData.googleProfile?.photoURL || "").trim(),
          existingUid: otpData.googleProfile?.existingUid
            ? String(otpData.googleProfile.existingUid)
            : null,
        },
      };
    });

    if (!txOutcome.ok) {
      await logSecurityEvent({
        action: "auth.google_setup_complete",
        severity: "warn",
        actorEmail: cleanEmail,
        ip,
        outcome: "denied",
        reason: txOutcome.error,
      });
      return NextResponse.json({ error: txOutcome.error }, { status: txOutcome.status });
    }

    const { name, photoURL, existingUid } = txOutcome.googleProfile;
    let finalUid = "";

    if (existingUid) {
      // Legacy Google-only account: preserve existing UID, order history, and role while adding password login
      const existingUser = await getAuthUserByUid(existingUid);
      if (!existingUser) {
        return NextResponse.json(
          { error: "Existing account could not be found. Please try again." },
          { status: 404 }
        );
      }
      if (existingUser.disabled) {
        return NextResponse.json({ error: "This account has been disabled." }, { status: 403 });
      }
      if ((existingUser.email || "").trim().toLowerCase() !== cleanEmail) {
        return NextResponse.json({ error: "Account email mismatch." }, { status: 403 });
      }

      await setPasswordOnExistingAuthUser(existingUid, {
        password,
        displayName: existingUser.displayName ? undefined : name || undefined,
      });
      await syncCompletedGoogleUser(
        existingUid,
        cleanEmail,
        name || existingUser.displayName || "",
        photoURL || existingUser.photoURL || ""
      );
      finalUid = existingUid;
    } else {
      // Brand-new Google user: create Firebase Auth account now that BOTH OTP and password are complete
      const alreadyExists = await getAuthUserByEmail(cleanEmail);
      if (alreadyExists) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in instead." },
          { status: 409 }
        );
      }

      const createdUser = await createPasswordAuthUser({
        email: cleanEmail,
        password,
        displayName: name || undefined,
        photoURL: photoURL || undefined,
      });

      await syncCompletedGoogleUser(createdUser.uid, cleanEmail, name, photoURL);
      finalUid = createdUser.uid;
    }

    const customToken = await issueCustomAuthToken(finalUid);

    await logSecurityEvent({
      action: "auth.google_setup_complete",
      severity: "info",
      actorUid: finalUid,
      actorEmail: cleanEmail,
      ip,
      outcome: "allowed",
      metadata: { upgradedLegacyAccount: Boolean(existingUid) },
    });

    return NextResponse.json({
      success: true,
      customToken,
      message: "Password set successfully! Signing you in...",
    });
  } catch (err: any) {
    console.error("[Google Complete] Unexpected error:", err?.code || err?.message);
    return NextResponse.json(
      { error: "Failed to complete account setup. Please try again." },
      { status: 500 }
    );
  }
}
