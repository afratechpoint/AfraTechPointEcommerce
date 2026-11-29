import crypto from "crypto";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { sendEmail } from "@/lib/email/sendEmail";
import { OtpEmail } from "@/emails/renderers/index";
import { syncVerifiedUserRecord } from "@/lib/auth-sync";
import { isSafeHttpUrl } from "@/lib/security/validation";
import { timingSafeSecretEquals } from "@/lib/security/crypto-helpers";

export const GOOGLE_SETUP_OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const GOOGLE_SETUP_PASSWORD_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const GOOGLE_SETUP_RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
export const GOOGLE_SETUP_MAX_OTP_ATTEMPTS = 5;

export interface GoogleSetupRecord {
  type: "google_setup";
  stage: "otp" | "password_setup";
  email: string;
  otpHash: string | null;
  otpSalt: string | null;
  resendTokenHash: string;
  setupTokenHash: string | null;
  expiresAt: number;
  setupExpiresAt?: number;
  attempts: number;
  createdAtMs: number;
  createdAt?: Date;
  googleProfile: {
    name: string;
    photoURL: string;
    existingUid: string | null;
  };
}

export interface GoogleAuthAdapterUser {
  uid: string;
  email?: string;
  displayName?: string;
  photoURL?: string;
  disabled?: boolean;
  providerData: Array<{ providerId: string }>;
}

export interface GoogleOnboardingTestHooks {
  getUserByUid: (uid: string) => Promise<GoogleAuthAdapterUser | null>;
  getUserByEmail: (email: string) => Promise<GoogleAuthAdapterUser | null>;
  deleteUser: (uid: string) => Promise<void>;
  createUser: (input: {
    email: string;
    password: string;
    displayName?: string;
    photoURL?: string;
    emailVerified: boolean;
  }) => Promise<GoogleAuthAdapterUser>;
  updateUser: (
    uid: string,
    input: { password: string; emailVerified: boolean; displayName?: string }
  ) => Promise<GoogleAuthAdapterUser>;
  createCustomToken: (uid: string) => Promise<string>;
  hasExistingFirestoreProfile: (uid: string) => Promise<boolean>;
  syncProfile: (uid: string, email: string, name: string, photoURL: string) => Promise<void>;
  sendOtpEmail: (input: { to: string; customerName: string; otp: string }) => Promise<{ success: boolean }>;
}

function isSecurityTestMode(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.AFRA_SECURITY_TEST_MODE === "1";
}

const testOtpStore = new Map<string, GoogleSetupRecord>();
let testHooksOverride: GoogleOnboardingTestHooks | null = null;

export function setGoogleOnboardingTestHooks(hooks: GoogleOnboardingTestHooks | null) {
  if (!isSecurityTestMode()) {
    throw new Error("Google onboarding test hooks are disabled outside security test mode.");
  }
  testHooksOverride = hooks;
  testOtpStore.clear();
}

export function resetGoogleOnboardingTestState() {
  if (!isSecurityTestMode()) return;
  testOtpStore.clear();
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashSessionToken(token: string, purpose: "resend" | "setup"): string {
  const rawMaterial =
    process.env.OTP_ENCRYPTION_SECRET ||
    process.env.FIREBASE_PRIVATE_KEY ||
    process.env.STEADFAST_SECRET_KEY ||
    (process.env.NODE_ENV === "production"
      ? ""
      : "afra-dev-local-fallback-key-material-do-not-use-in-prod");

  if (!rawMaterial) {
    throw new Error("Server secret key material is not configured.");
  }

  return crypto
    .createHmac("sha256", `${rawMaterial}:google-setup:${purpose}`)
    .update(token.trim(), "utf8")
    .digest("hex");
}

export function verifySessionToken(
  candidateToken: string,
  expectedHash: string | null | undefined,
  purpose: "resend" | "setup"
): boolean {
  if (!candidateToken || !expectedHash) return false;
  const computed = hashSessionToken(candidateToken, purpose);
  return timingSafeSecretEquals(computed, expectedHash);
}

export async function getOtpDoc(cleanEmail: string): Promise<Record<string, any> | null> {
  if (isSecurityTestMode() && testHooksOverride) {
    const rec = testOtpStore.get(cleanEmail);
    return rec ? structuredClone(rec) : null;
  }
  const snap = await adminDb.collection("otps").doc(cleanEmail).get();
  return snap.exists ? snap.data() || null : null;
}

export async function setOtpDoc(cleanEmail: string, record: GoogleSetupRecord): Promise<void> {
  if (isSecurityTestMode() && testHooksOverride) {
    testOtpStore.set(cleanEmail, structuredClone(record));
    return;
  }
  await adminDb.collection("otps").doc(cleanEmail).set(record);
}

export async function deleteOtpDoc(cleanEmail: string): Promise<void> {
  if (isSecurityTestMode() && testHooksOverride) {
    testOtpStore.delete(cleanEmail);
    return;
  }
  await adminDb.collection("otps").doc(cleanEmail).delete().catch(() => {});
}

export interface OtpTransactionContext {
  get: () => Promise<Record<string, any> | null>;
  update: (patch: Record<string, any>) => void;
  delete: () => void;
}

export async function runOtpDocTransaction<T>(
  cleanEmail: string,
  fn: (ctx: OtpTransactionContext) => Promise<T>
): Promise<T> {
  if (isSecurityTestMode() && testHooksOverride) {
    type PendingAction =
      | { kind: "none" }
      | { kind: "delete" }
      | { kind: "update"; patch: Record<string, any> };
    const state: { action: PendingAction } = { action: { kind: "none" } };

    const result = await fn({
      get: async () => {
        const rec = testOtpStore.get(cleanEmail);
        return rec ? structuredClone(rec) : null;
      },
      update: (patch) => {
        state.action = { kind: "update", patch };
      },
      delete: () => {
        state.action = { kind: "delete" };
      },
    });

    if (state.action.kind === "delete") {
      testOtpStore.delete(cleanEmail);
    } else if (state.action.kind === "update") {
      const current = testOtpStore.get(cleanEmail);
      if (current) {
        testOtpStore.set(cleanEmail, { ...current, ...state.action.patch } as GoogleSetupRecord);
      }
    }
    return result;
  }

  const otpDocRef = adminDb.collection("otps").doc(cleanEmail);
  return adminDb.runTransaction(async (tx: any) => {
    return fn({
      get: async () => {
        const snap = await tx.get(otpDocRef);
        return snap.exists ? snap.data() || null : null;
      },
      update: (patch) => {
        tx.update(otpDocRef, patch);
      },
      delete: () => {
        tx.delete(otpDocRef);
      },
    });
  });
}

export async function getAuthUserByUid(uid: string): Promise<GoogleAuthAdapterUser | null> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.getUserByUid(uid);
  }
  if (!adminAuth) throw new Error("Firebase Admin Auth is not initialized.");
  try {
    const rec = await adminAuth.getUser(uid);
    return {
      uid: rec.uid,
      email: rec.email,
      displayName: rec.displayName,
      photoURL: rec.photoURL,
      disabled: rec.disabled,
      providerData: (rec.providerData || []).map((p: any) => ({ providerId: String(p.providerId || "") })),
    };
  } catch (err: any) {
    if (err?.code === "auth/user-not-found") return null;
    throw err;
  }
}

export async function getAuthUserByEmail(email: string): Promise<GoogleAuthAdapterUser | null> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.getUserByEmail(email);
  }
  if (!adminAuth) throw new Error("Firebase Admin Auth is not initialized.");
  try {
    const rec = await adminAuth.getUserByEmail(email);
    return {
      uid: rec.uid,
      email: rec.email,
      displayName: rec.displayName,
      photoURL: rec.photoURL,
      disabled: rec.disabled,
      providerData: (rec.providerData || []).map((p: any) => ({ providerId: String(p.providerId || "") })),
    };
  } catch (err: any) {
    if (err?.code === "auth/user-not-found") return null;
    throw err;
  }
}

export async function deleteAuthUser(uid: string): Promise<void> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.deleteUser(uid);
  }
  if (!adminAuth) throw new Error("Firebase Admin Auth is not initialized.");
  await adminAuth.deleteUser(uid);
}

export async function createPasswordAuthUser(input: {
  email: string;
  password: string;
  displayName?: string;
  photoURL?: string;
}): Promise<GoogleAuthAdapterUser> {
  const safePhoto = input.photoURL && isSafeHttpUrl(input.photoURL) ? input.photoURL.trim().slice(0, 1024) : undefined;
  const cleanName = input.displayName ? input.displayName.trim().slice(0, 100) : undefined;

  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.createUser({
      email: input.email,
      password: input.password,
      displayName: cleanName,
      photoURL: safePhoto,
      emailVerified: true,
    });
  }

  if (!adminAuth) throw new Error("Firebase Admin Auth is not initialized.");
  const rec = await adminAuth.createUser({
    email: input.email,
    password: input.password,
    ...(cleanName ? { displayName: cleanName } : {}),
    ...(safePhoto ? { photoURL: safePhoto } : {}),
    emailVerified: true,
  });

  return {
    uid: rec.uid,
    email: rec.email,
    displayName: rec.displayName,
    photoURL: rec.photoURL,
    disabled: rec.disabled,
    providerData: (rec.providerData || []).map((p: any) => ({ providerId: String(p.providerId || "") })),
  };
}

export async function setPasswordOnExistingAuthUser(
  uid: string,
  input: { password: string; displayName?: string }
): Promise<GoogleAuthAdapterUser> {
  const cleanName = input.displayName ? input.displayName.trim().slice(0, 100) : undefined;

  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.updateUser(uid, {
      password: input.password,
      emailVerified: true,
      ...(cleanName ? { displayName: cleanName } : {}),
    });
  }

  if (!adminAuth) throw new Error("Firebase Admin Auth is not initialized.");
  const rec = await adminAuth.updateUser(uid, {
    password: input.password,
    emailVerified: true,
    ...(cleanName ? { displayName: cleanName } : {}),
  });

  return {
    uid: rec.uid,
    email: rec.email,
    displayName: rec.displayName,
    photoURL: rec.photoURL,
    disabled: rec.disabled,
    providerData: (rec.providerData || []).map((p: any) => ({ providerId: String(p.providerId || "") })),
  };
}

export async function issueCustomAuthToken(uid: string): Promise<string> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.createCustomToken(uid);
  }
  if (!adminAuth) throw new Error("Firebase Admin Auth is not initialized.");
  return adminAuth.createCustomToken(uid);
}

export async function hasExistingUserProfileOrOrders(uid: string): Promise<boolean> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.hasExistingFirestoreProfile(uid);
  }
  try {
    const userSnap = await adminDb.collection("users").doc(uid).get();
    if (userSnap.exists) return true;
  } catch {}
  try {
    const orderSnap = await adminDb.collection("orders").where("userId", "==", uid).limit(1).get();
    if (!orderSnap.empty) return true;
  } catch {}
  return false;
}

export async function syncCompletedGoogleUser(
  uid: string,
  email: string,
  name: string,
  photoURL: string
): Promise<void> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.syncProfile(uid, email, name, photoURL);
  }
  await syncVerifiedUserRecord(uid, email, name, photoURL);
}

export async function sendGoogleSetupOtpEmail(input: {
  to: string;
  customerName: string;
  otp: string;
}): Promise<{ success: boolean }> {
  if (isSecurityTestMode() && testHooksOverride) {
    return testHooksOverride.sendOtpEmail(input);
  }
  return sendEmail({
    to: input.to,
    subject: "Verify Your Gmail & Set Password — Afra Tech Point",
    template: OtpEmail,
    props: {
      customerName: input.customerName || "Customer",
      otp: input.otp,
      actionType: "google_setup",
    },
  });
}
