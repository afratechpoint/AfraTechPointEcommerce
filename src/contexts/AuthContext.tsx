"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import {
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
  logOut,
  sendPasswordReset,
} from "@/lib/firebase/auth";
import { syncUserToFirestore } from "@/app/actions/auth";

export type GoogleSignInOutcome =
  | { status: "ready" }
  | {
      status: "otp_required";
      email: string;
      name: string;
      resendToken: string;
      reusedExistingOtp?: boolean;
      cooldownRemainingSeconds?: number;
      message?: string;
    };

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  role: string | null;
  isAdmin: boolean;
  isShopManager: boolean;
  isOrderManager: boolean;
  displayName: string | null;
  photoURL: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  googleSignIn: () => Promise<GoogleSignInOutcome>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [photoURL, setPhotoURL] = useState<string | null>(null);

  // Prevents onAuthStateChanged from exposing or syncing a temporary Google popup
  // user before /api/auth/google/initiate verifies whether OTP + password setup is needed.
  const suppressAuthStateRef = useRef(false);

  const adminEmails = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
    .toLowerCase()
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  const isAdminByEmail = user?.email ? adminEmails.includes(user.email.trim().toLowerCase()) : false;

  const isAdmin = role === "admin" || isAdminByEmail;
  const isShopManager = role === "shop_manager";
  const isOrderManager = role === "order_manager";

  const syncSignedInUser = useCallback(async (firebaseUser: User | null) => {
    setUser(firebaseUser);
    if (firebaseUser) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const result = await syncUserToFirestore(
          idToken,
          firebaseUser.displayName || "",
          firebaseUser.photoURL || ""
        );

        if (result.success && result.userData) {
          setDisplayName(result.userData.displayName || firebaseUser.displayName || null);
          setPhotoURL(result.userData.photoURL || firebaseUser.photoURL || null);
          setRole(result.userData.role || "customer");
        } else {
          setDisplayName(firebaseUser.displayName);
          setPhotoURL(firebaseUser.photoURL);
          setRole("customer");
        }

        const tokenResult = await firebaseUser.getIdTokenResult();
        const claimRole = tokenResult.claims.role as string | undefined;
        if (claimRole !== (result.userData?.role || "customer")) {
          firebaseUser.getIdToken(true).catch(() => {});
        }
      } catch {
        setRole("customer");
        setDisplayName(firebaseUser.displayName);
        setPhotoURL(firebaseUser.photoURL);
      }
    } else {
      setRole(null);
      setDisplayName(null);
      setPhotoURL(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (suppressAuthStateRef.current) {
        return;
      }
      await syncSignedInUser(firebaseUser);
    });
    return () => unsubscribe();
  }, [syncSignedInUser]);

  const signIn = async (email: string, password: string) => {
    await signInWithEmail(email, password);
  };

  const signUp = async (name: string, email: string, password: string) => {
    const cred = await signUpWithEmail(name, email, password);
    if (cred.user) {
      cred.user
        .getIdToken()
        .then((idToken) => syncUserToFirestore(idToken, name, cred.user.photoURL || ""))
        .catch(() => {});
    }
  };

  const googleSignIn = async (): Promise<GoogleSignInOutcome> => {
    suppressAuthStateRef.current = true;
    try {
      const cred = await signInWithGoogle();
      const idToken = await cred.user.getIdToken();

      const res = await fetch("/api/auth/google/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        await logOut().catch(() => {});
        throw new Error(data.error || "Unable to continue with Google. Please try again.");
      }

      if (data.status === "otp_required") {
        // Immediately sign out while auth-state listener is suppressed so the account
        // stays strictly closed until Gmail OTP + Password setup completes.
        await logOut().catch(() => {});
        setUser(null);
        setRole(null);
        setDisplayName(null);
        setPhotoURL(null);
        return {
          status: "otp_required",
          email: String(data.email || cred.user.email || ""),
          name: String(data.name || cred.user.displayName || ""),
          resendToken: String(data.resendToken || ""),
          reusedExistingOtp: Boolean(data.reusedExistingOtp),
          cooldownRemainingSeconds:
            typeof data.cooldownRemainingSeconds === "number"
              ? data.cooldownRemainingSeconds
              : 60,
          message: typeof data.message === "string" ? data.message : undefined,
        };
      }

      // Returning user who already has a password configured -> finalize sign-in cleanly
      suppressAuthStateRef.current = false;
      await syncSignedInUser(cred.user);
      return { status: "ready" };
    } catch (err) {
      if (auth.currentUser) {
        await logOut().catch(() => {});
      }
      throw err;
    } finally {
      suppressAuthStateRef.current = false;
    }
  };

  const logout = async () => {
    const currentUser = auth.currentUser;
    if (currentUser && typeof window !== "undefined") {
      // 1. Remove cached personal profile data from shared browser localStorage
      try {
        localStorage.removeItem(`afra_profile_${currentUser.uid}`);
      } catch {}

      // 2. Unregister active FCM push token on the server so another user on the same device
      // does not receive previous user/admin notifications
      try {
        const savedPushToken = sessionStorage.getItem("afra_fcm_token");
        if (savedPushToken) {
          const idToken = await currentUser.getIdToken().catch(() => null);
          if (idToken) {
            await fetch("/api/push-token", {
              method: "DELETE",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({ token: savedPushToken }),
            }).catch(() => {});
          }
          sessionStorage.removeItem("afra_fcm_token");
        }
      } catch {}
    }

    await logOut();
  };

  const resetPassword = async (email: string) => {
    await sendPasswordReset(email);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        role,
        isAdmin,
        isShopManager,
        isOrderManager,
        displayName,
        photoURL,
        signIn,
        signUp,
        googleSignIn,
        logout,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
