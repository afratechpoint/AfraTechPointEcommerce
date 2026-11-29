"use server";

import { isConfiguredAdminEmail, verifyIdTokenString } from "@/lib/auth-server";
import { syncVerifiedUserRecord } from "@/lib/auth-sync";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { logSecurityEvent } from "@/lib/security/audit-log";

/**
 * Authenticated Server Action to sync the currently signed-in user's profile.
 * Derives `uid` and `email` strictly from the verified Firebase ID token —
 * never trusts client-supplied `uid`, `email`, or `role`.
 */
export async function syncUserToFirestore(
  idToken: string,
  displayName?: string,
  photoURL?: string
) {
  try {
    const decoded = await verifyIdTokenString(idToken);
    if (!decoded?.uid) {
      await logSecurityEvent({
        action: "auth.sync_user",
        severity: "warn",
        outcome: "denied",
        reason: "Missing or invalid Firebase ID token on syncUserToFirestore",
      });
      return { success: false, error: "Unauthorized" };
    }

    // Defense-in-depth: block brand-new Google-only sessions from creating a Firestore
    // profile until they have completed Gmail OTP verification + password setup.
    if (decoded.firebase?.sign_in_provider === "google.com" && adminAuth) {
      try {
        const userRec = await adminAuth.getUser(decoded.uid);
        const hasPassword = (userRec.providerData || []).some(
          (p: any) => p.providerId === "password"
        );
        if (!hasPassword && !isConfiguredAdminEmail(decoded.email)) {
          const existingSnap = await adminDb.collection("users").doc(decoded.uid).get();
          if (!existingSnap.exists) {
            return {
              success: false,
              error: "Please verify your Gmail OTP and set a password to open your account.",
            };
          }
        }
      } catch {
        // Proceed with normal error handling below if Admin Auth lookup fails
      }
    }

    const userData = await syncVerifiedUserRecord(
      decoded.uid,
      decoded.email || "",
      displayName || decoded.name || "",
      photoURL || decoded.picture || ""
    );

    return {
      success: true,
      userData,
    };
  } catch (error: any) {
    console.error("[syncUserToFirestore] Failed:", error?.message);
    return { success: false, error: "Failed to sync account." };
  }
}
