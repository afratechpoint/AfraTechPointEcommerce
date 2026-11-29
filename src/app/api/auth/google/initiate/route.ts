import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isConfiguredAdminEmail, verifyIdTokenString } from "@/lib/auth-server";
import { generateSecureOtp, hashOtp } from "@/lib/security/crypto-helpers";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getClientIp, logSecurityEvent } from "@/lib/security/audit-log";
import {
  deleteAuthUser,
  deleteOtpDoc,
  generateSessionToken,
  getAuthUserByUid,
  getOtpDoc,
  GOOGLE_SETUP_OTP_TTL_MS,
  GOOGLE_SETUP_RESEND_COOLDOWN_MS,
  hasExistingUserProfileOrOrders,
  hashSessionToken,
  sendGoogleSetupOtpEmail,
  setOtpDoc,
  syncCompletedGoogleUser,
} from "@/lib/security/google-onboarding";

const initiateSchema = z.object({
  idToken: z.string().min(20, "Invalid authentication token").max(8192),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);

  try {
    // 1. Per-IP rate limit
    const ipLimit = await checkRateLimit({
      bucket: "google_init_ip",
      identifier: ip,
      limit: 15,
      windowMs: 10 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }

    const rawBody = await req.json().catch(() => null);
    const parsed = initiateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Authentication token is required." },
        { status: 400 }
      );
    }

    // 2. Strictly verify Firebase ID token on the server (never trust client email/uid)
    const decoded = await verifyIdTokenString(parsed.data.idToken, true);
    if (!decoded?.uid) {
      await logSecurityEvent({
        action: "auth.google_initiate",
        severity: "warn",
        ip,
        outcome: "denied",
        reason: "Invalid or revoked Firebase ID token",
      });
      return NextResponse.json({ error: "Invalid Google authentication session." }, { status: 401 });
    }

    const signInProvider = decoded.firebase?.sign_in_provider;
    if (signInProvider && signInProvider !== "google.com") {
      await logSecurityEvent({
        action: "auth.google_initiate",
        severity: "warn",
        actorUid: decoded.uid,
        actorEmail: decoded.email,
        ip,
        outcome: "denied",
        reason: `Unexpected sign-in provider: ${String(signInProvider)}`,
      });
      return NextResponse.json({ error: "Only Google sign-in sessions are accepted here." }, { status: 400 });
    }

    // 3. Load authoritative user record from Firebase Admin Auth
    const userRecord = await getAuthUserByUid(decoded.uid);
    if (!userRecord) {
      return NextResponse.json({ error: "Google account session could not be verified." }, { status: 401 });
    }

    if (userRecord.disabled) {
      return NextResponse.json({ error: "This account has been disabled." }, { status: 403 });
    }

    const cleanEmail = String(userRecord.email || decoded.email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json(
        { error: "Your Google account does not provide a valid email address." },
        { status: 400 }
      );
    }

    // 4. Per-email rate limit
    const emailLimit = await checkRateLimit({
      bucket: "google_init_email",
      identifier: cleanEmail,
      limit: 8,
      windowMs: 10 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts for this Gmail. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
      );
    }

    const resolvedName = String(userRecord.displayName || decoded.name || "").trim().slice(0, 100) || "Customer";
    const resolvedPhoto = String(userRecord.photoURL || decoded.picture || "").trim().slice(0, 1024);

    // 5. Check whether this account ALREADY has an email/password credential configured
    const hasPassword = userRecord.providerData.some((p) => p.providerId === "password");
    if (hasPassword) {
      await syncCompletedGoogleUser(userRecord.uid, cleanEmail, resolvedName, resolvedPhoto);
      await logSecurityEvent({
        action: "auth.google_login_ready",
        severity: "info",
        actorUid: userRecord.uid,
        actorEmail: cleanEmail,
        ip,
        outcome: "allowed",
      });
      return NextResponse.json({
        status: "ready",
        email: cleanEmail,
        name: resolvedName,
      });
    }

    // 6. Account has NO password yet!
    // Check if this is an existing legacy Google-only account (has Firestore profile/orders or admin email)
    // vs. a brand-new user who just clicked "Continue with Google" for the first time.
    const isLegacyAccount =
      isConfiguredAdminEmail(cleanEmail) || (await hasExistingUserProfileOrOrders(userRecord.uid));

    if (!isLegacyAccount) {
      // CRITICAL: Immediately remove the premature Firebase Auth user so NO account exists
      // until the user verifies their Gmail OTP AND sets a password!
      await deleteAuthUser(userRecord.uid);
    }

    // 7. Check existing OTP document (handle resend cooldown gracefully)
    const existingOtp = await getOtpDoc(cleanEmail);
    const now = Date.now();
    const resendToken = generateSessionToken();
    const resendTokenHash = hashSessionToken(resendToken, "resend");

    if (existingOtp) {
      const prevCreatedMs =
        typeof existingOtp.createdAtMs === "number"
          ? existingOtp.createdAtMs
          : existingOtp.createdAt?.toDate
          ? existingOtp.createdAt.toDate().getTime()
          : 0;
      const elapsedMs = prevCreatedMs ? now - prevCreatedMs : GOOGLE_SETUP_RESEND_COOLDOWN_MS + 1;

      // If an active Google setup OTP was just dispatched within the 45s cooldown,
      // reuse it seamlessly without triggering duplicate email spam.
      if (
        existingOtp.type === "google_setup" &&
        existingOtp.stage === "otp" &&
        existingOtp.otpHash &&
        existingOtp.otpSalt &&
        now < Number(existingOtp.expiresAt || 0) &&
        elapsedMs < GOOGLE_SETUP_RESEND_COOLDOWN_MS
      ) {
        const cooldownRemainingSeconds = Math.max(
          1,
          Math.ceil((GOOGLE_SETUP_RESEND_COOLDOWN_MS - elapsedMs) / 1000)
        );
        await setOtpDoc(cleanEmail, {
          type: "google_setup",
          stage: "otp",
          email: cleanEmail,
          otpHash: existingOtp.otpHash,
          otpSalt: existingOtp.otpSalt,
          resendTokenHash,
          setupTokenHash: null,
          expiresAt: Number(existingOtp.expiresAt),
          attempts: Number(existingOtp.attempts || 0),
          createdAtMs: prevCreatedMs || now,
          createdAt: new Date(prevCreatedMs || now),
          googleProfile: {
            name: resolvedName,
            photoURL: resolvedPhoto,
            existingUid: isLegacyAccount ? userRecord.uid : null,
          },
        });

        return NextResponse.json({
          status: "otp_required",
          email: cleanEmail,
          name: resolvedName,
          resendToken,
          reusedExistingOtp: true,
          cooldownRemainingSeconds,
          message: `A 6-digit verification code was already sent to ${cleanEmail}. Please enter it to continue.`,
        });
      }

      if (prevCreatedMs && elapsedMs < GOOGLE_SETUP_RESEND_COOLDOWN_MS) {
        return NextResponse.json(
          { error: "Please wait a moment before requesting another verification code." },
          { status: 429 }
        );
      }
    }

    // 8. Generate CSPRNG 6-digit OTP and persist hashed record
    const otp = generateSecureOtp();
    const { hash: otpHash, salt: otpSalt } = hashOtp(otp);

    await setOtpDoc(cleanEmail, {
      type: "google_setup",
      stage: "otp",
      email: cleanEmail,
      otpHash,
      otpSalt,
      resendTokenHash,
      setupTokenHash: null,
      expiresAt: now + GOOGLE_SETUP_OTP_TTL_MS,
      attempts: 0,
      createdAtMs: now,
      createdAt: new Date(now),
      googleProfile: {
        name: resolvedName,
        photoURL: resolvedPhoto,
        existingUid: isLegacyAccount ? userRecord.uid : null,
      },
    });

    // 9. Dispatch Gmail verification OTP email
    const emailResult = await sendGoogleSetupOtpEmail({
      to: cleanEmail,
      customerName: resolvedName,
      otp,
    });

    if (!emailResult.success) {
      await deleteOtpDoc(cleanEmail);
      return NextResponse.json(
        { error: "Failed to send verification code to your Gmail. Please try again." },
        { status: 500 }
      );
    }

    await logSecurityEvent({
      action: "auth.google_setup_otp_sent",
      severity: "info",
      actorEmail: cleanEmail,
      ip,
      outcome: "allowed",
      metadata: { isLegacyAccount },
    });

    return NextResponse.json({
      status: "otp_required",
      email: cleanEmail,
      name: resolvedName,
      resendToken,
      reusedExistingOtp: false,
      cooldownRemainingSeconds: 60,
      message: `A 6-digit verification code has been sent to ${cleanEmail}. Verify your Gmail and set a password to open your account.`,
    });
  } catch (err: any) {
    console.error("[Google Initiate] Unexpected error:", err?.code || err?.message);
    return NextResponse.json(
      { error: "Unable to initiate Google verification. Please try again." },
      { status: 500 }
    );
  }
}
