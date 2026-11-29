import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyOtpHash } from "@/lib/security/crypto-helpers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";
import {
  generateSessionToken,
  GOOGLE_SETUP_MAX_OTP_ATTEMPTS,
  GOOGLE_SETUP_PASSWORD_TTL_MS,
  hashSessionToken,
  runOtpDocTransaction,
  verifySessionToken,
} from "@/lib/security/google-onboarding";

const verifyGoogleOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(200),
  otp: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d{6}$/.test(v), "Enter a valid 6-digit verification code."),
  resendToken: z.string().min(32, "Invalid verification session").max(256),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  try {
    const ipLimit = await checkRateLimit({
      bucket: "google_verify_ip",
      identifier: ip,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait before trying again." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = verifyGoogleOtpSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Email and 6-digit OTP code are required." },
        { status: 400 }
      );
    }

    const cleanEmail = parsed.data.email.toLowerCase();
    const cleanOtp = parsed.data.otp;
    const { resendToken } = parsed.data;

    const emailLimit = await checkRateLimit({
      bucket: "google_verify_email",
      identifier: cleanEmail,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please start Google sign-in again later." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
      );
    }

    // Atomic transactional verification: prevents concurrent brute force and OTP replay.
    // On success, burns the OTP and transitions to stage="password_setup" WITHOUT creating the account yet.
    const txOutcome = await runOtpDocTransaction(cleanEmail, async (ctx) => {
      const otpData = await ctx.get();
      if (!otpData) {
        return {
          ok: false as const,
          status: 400,
          error: "No active verification code found or it has expired. Please try Google sign-in again.",
        };
      }

      if (otpData.type !== "google_setup" || otpData.stage !== "otp") {
        return {
          ok: false as const,
          status: 400,
          error: "Invalid verification stage. Please restart Google sign-in.",
        };
      }

      if (!verifySessionToken(resendToken, otpData.resendTokenHash, "resend")) {
        return {
          ok: false as const,
          status: 403,
          error: "Your Google verification session expired. Please click Continue with Google again.",
        };
      }

      if (Date.now() > Number(otpData.expiresAt || 0)) {
        ctx.delete();
        return {
          ok: false as const,
          status: 400,
          error: "This verification code has expired. Please request a new code.",
        };
      }

      const currentAttempts = Number(otpData.attempts || 0);
      if (currentAttempts >= GOOGLE_SETUP_MAX_OTP_ATTEMPTS) {
        ctx.delete();
        return {
          ok: false as const,
          status: 400,
          error: "Too many failed attempts. Please start Google sign-in again.",
        };
      }

      const isMatch =
        otpData.otpHash && otpData.otpSalt
          ? verifyOtpHash(cleanOtp, otpData.otpHash, otpData.otpSalt)
          : false;

      if (!isMatch) {
        const nextAttempts = currentAttempts + 1;
        if (nextAttempts >= GOOGLE_SETUP_MAX_OTP_ATTEMPTS) {
          ctx.delete();
        } else {
          ctx.update({ attempts: nextAttempts });
        }
        const remaining = Math.max(0, GOOGLE_SETUP_MAX_OTP_ATTEMPTS - nextAttempts);
        return {
          ok: false as const,
          status: 400,
          error:
            remaining > 0
              ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
              : "Too many failed attempts. Please start Google sign-in again.",
        };
      }

      // OTP matched! Burn OTP hashes immediately and issue a single-use password setup token.
      const setupToken = generateSessionToken();
      const setupTokenHash = hashSessionToken(setupToken, "setup");

      ctx.update({
        stage: "password_setup",
        otpHash: null,
        otpSalt: null,
        setupTokenHash,
        setupExpiresAt: Date.now() + GOOGLE_SETUP_PASSWORD_TTL_MS,
        attempts: 0,
      });

      return {
        ok: true as const,
        setupToken,
        name: String(otpData.googleProfile?.name || ""),
      };
    });

    if (!txOutcome.ok) {
      await logSecurityEvent({
        action: "auth.google_otp_verify",
        severity: "warn",
        actorEmail: cleanEmail,
        ip,
        outcome: "denied",
        reason: txOutcome.error,
      });
      return NextResponse.json({ error: txOutcome.error }, { status: txOutcome.status });
    }

    await logSecurityEvent({
      action: "auth.google_otp_verify",
      severity: "info",
      actorEmail: cleanEmail,
      ip,
      outcome: "allowed",
    });

    return NextResponse.json({
      success: true,
      setupToken: txOutcome.setupToken,
      email: cleanEmail,
      name: txOutcome.name,
      message: "Gmail verified! Now set a password to activate your account.",
    });
  } catch (err: any) {
    console.error("[Google Verify OTP] Unexpected error:", err?.code || err?.message);
    return NextResponse.json({ error: "Failed to verify code." }, { status: 500 });
  }
}
