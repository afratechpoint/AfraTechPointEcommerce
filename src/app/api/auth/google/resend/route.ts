import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateSecureOtp, hashOtp } from "@/lib/security/crypto-helpers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";
import {
  getOtpDoc,
  GOOGLE_SETUP_OTP_TTL_MS,
  GOOGLE_SETUP_RESEND_COOLDOWN_MS,
  sendGoogleSetupOtpEmail,
  setOtpDoc,
  verifySessionToken,
} from "@/lib/security/google-onboarding";

const resendSchema = z.object({
  email: z.string().trim().email("A valid email is required").max(200),
  resendToken: z.string().min(32, "Invalid verification session").max(256),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  try {
    const ipLimit = await checkRateLimit({
      bucket: "google_resend_ip",
      identifier: ip,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many resend requests. Please wait a few minutes." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = resendSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request data." },
        { status: 400 }
      );
    }

    const cleanEmail = parsed.data.email.toLowerCase();
    const { resendToken } = parsed.data;

    const emailLimit = await checkRateLimit({
      bucket: "google_resend_email",
      identifier: cleanEmail,
      limit: 5,
      windowMs: 10 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification codes requested for this email. Please try again later." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
      );
    }

    const existing = await getOtpDoc(cleanEmail);
    if (
      !existing ||
      existing.type !== "google_setup" ||
      existing.stage !== "otp" ||
      !verifySessionToken(resendToken, existing.resendTokenHash, "resend")
    ) {
      await logSecurityEvent({
        action: "auth.google_otp_resend",
        severity: "warn",
        actorEmail: cleanEmail,
        ip,
        outcome: "denied",
        reason: "Missing or invalid Google setup resend token",
      });
      return NextResponse.json(
        { error: "Verification session expired. Please click Continue with Google again." },
        { status: 403 }
      );
    }

    const now = Date.now();
    const prevCreatedMs = Number(existing.createdAtMs || 0);
    if (prevCreatedMs && now - prevCreatedMs < GOOGLE_SETUP_RESEND_COOLDOWN_MS) {
      const retryAfter = Math.max(1, Math.ceil((GOOGLE_SETUP_RESEND_COOLDOWN_MS - (now - prevCreatedMs)) / 1000));
      return NextResponse.json(
        { error: `Please wait ${retryAfter}s before requesting another code.` },
        { status: 429, headers: { "Retry-After": String(retryAfter) } }
      );
    }

    const otp = generateSecureOtp();
    const { hash: otpHash, salt: otpSalt } = hashOtp(otp);
    const resolvedName = String(existing.googleProfile?.name || "Customer");

    await setOtpDoc(cleanEmail, {
      type: "google_setup",
      stage: "otp",
      email: cleanEmail,
      otpHash,
      otpSalt,
      resendTokenHash: existing.resendTokenHash,
      setupTokenHash: null,
      expiresAt: now + GOOGLE_SETUP_OTP_TTL_MS,
      attempts: 0,
      createdAtMs: now,
      createdAt: new Date(now),
      googleProfile: {
        name: resolvedName,
        photoURL: String(existing.googleProfile?.photoURL || ""),
        existingUid: existing.googleProfile?.existingUid ? String(existing.googleProfile.existingUid) : null,
      },
    });

    const emailResult = await sendGoogleSetupOtpEmail({
      to: cleanEmail,
      customerName: resolvedName,
      otp,
    });

    if (!emailResult.success) {
      return NextResponse.json(
        { error: "Failed to dispatch verification email. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `A new 6-digit verification code has been sent to ${cleanEmail}.`,
    });
  } catch (err: any) {
    console.error("[Google Resend] Unexpected error:", err?.code || err?.message);
    return NextResponse.json({ error: "Failed to resend verification code." }, { status: 500 });
  }
}
