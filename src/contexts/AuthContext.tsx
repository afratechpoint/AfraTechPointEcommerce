"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { toast } from "sonner";
import { auth } from "@/lib/firebase/client";
import {
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
  logOut,
  sendPasswordReset,
} from "@/lib/firebase/auth";
import { syncUserToFirestore } from "@/app/actions/auth";
import { useRealtime } from "@/lib/realtime-client";

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{16,64}$/;

function getSessionStorageKey(uid: string) {
  return `afra_session_id_${uid}`;
}

function getOrCreateDeviceSessionId(uid: string): string {
  if (typeof window === "undefined") return "";
  try {
    const key = getSessionStorageKey(uid);
    const existing = localStorage.getItem(key);
    if (existing && SESSION_ID_RE.test(existing)) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "")
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}${Math.random()
            .toString(36)
            .slice(2, 10)}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return "";
  }
}

async function detectClientDeviceHints(): Promise<{ isPwa: boolean; modelHint?: string }> {
  if (typeof window === "undefined") return { isPwa: false };
  const isPwa =
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    window.matchMedia?.("(display-mode: minimal-ui)")?.matches === true ||
    (window.navigator as any)?.standalone === true;

  let modelHint: string | undefined;
  try {
    const uaData = (navigator as any)?.userAgentData;
    if (uaData && typeof uaData.getHighEntropyValues === "function") {
      const high = await uaData.getHighEntropyValues(["model"]);
      if (typeof high?.model === "string" && high.model.trim()) {
        modelHint = high.model.trim().slice(0, 48);
      }
    }
  } catch {}

  return { isPwa, modelHint };
}

/**
 * Reads exact device coordinates silently ONLY when the user has already granted
 * browser Geolocation permission (never triggers an unexpected prompt).
 */
async function trySilentBrowserCoordinates(): Promise<{ lat: number; lon: number } | undefined> {
  if (typeof window === "undefined" || !("geolocation" in navigator)) return undefined;
  try {
    const perms = (navigator as any).permissions;
    if (!perms || typeof perms.query !== "function") return undefined;
    const status = await perms.query({ name: "geolocation" });
    if (status?.state !== "granted") return undefined;

    return await new Promise<{ lat: number; lon: number } | undefined>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          }),
        () => resolve(undefined),
        { enableHighAccuracy: true, timeout: 4500, maximumAge: 10 * 60 * 1000 }
      );
    });
  } catch {
    return undefined;
  }
}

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
  currentSessionId: string | null;
  verifyExactDeviceLocation: () => Promise<{ ok: boolean; location?: string; error?: string }>;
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
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Prevents onAuthStateChanged from exposing or syncing a temporary Google popup
  // user before /api/auth/google/initiate verifies whether OTP + password setup is needed.
  const suppressAuthStateRef = useRef(false);
  const handlingRemoteLogoutRef = useRef(false);

  const adminEmails = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
    .toLowerCase()
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  const isAdminByEmail = user?.email ? adminEmails.includes(user.email.trim().toLowerCase()) : false;

  const isAdmin = role === "admin" || isAdminByEmail;
  const isShopManager = role === "shop_manager";
  const isOrderManager = role === "order_manager";

  const enforceRemoteLogout = useCallback(async (uid: string) => {
    if (handlingRemoteLogoutRef.current) return;
    handlingRemoteLogoutRef.current = true;
    try {
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem(getSessionStorageKey(uid));
          localStorage.removeItem(`afra_profile_${uid}`);
          sessionStorage.removeItem("afra_fcm_token");
        } catch {}
      }
      setCurrentSessionId(null);
      await logOut().catch(() => {});
      toast.error("You were logged out from another device.");
      if (typeof window !== "undefined" && window.location.pathname !== "/login") {
        window.location.replace("/login?reason=session_revoked");
      }
    } finally {
      setTimeout(() => {
        handlingRemoteLogoutRef.current = false;
      }, 2000);
    }
  }, []);

  const syncDeviceSession = useCallback(
    async (firebaseUser: User, mode: "register" | "check" = "register") => {
      if (typeof window === "undefined") return;
      const sessionId = getOrCreateDeviceSessionId(firebaseUser.uid);
      if (!sessionId) return;
      setCurrentSessionId(sessionId);

      try {
        const idToken = await firebaseUser.getIdToken();
        if (mode === "check") {
          const res = await fetch(
            `/api/account/sessions?checkSessionId=${encodeURIComponent(sessionId)}&onlyCheck=1`,
            {
              headers: { Authorization: `Bearer ${idToken}` },
              cache: "no-store",
            }
          );
          if (res.status === 401) {
            const body = await res.json().catch(() => ({}));
            if (body?.code === "SESSION_REVOKED" || body?.revoked) {
              await enforceRemoteLogout(firebaseUser.uid);
            }
          }
          return;
        }

        const [hints, silentCoords] = await Promise.all([
          detectClientDeviceHints(),
          trySilentBrowserCoordinates(),
        ]);
        const res = await fetch("/api/account/sessions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            sessionId,
            isPwa: hints.isPwa,
            modelHint: hints.modelHint,
            ...(silentCoords ? { coordinates: silentCoords } : {}),
          }),
        });

        if (res.status === 401) {
          const body = await res.json().catch(() => ({}));
          if (body?.code === "SESSION_REVOKED" || body?.revoked) {
            await enforceRemoteLogout(firebaseUser.uid);
          }
        }
      } catch {
        // Silent — never disrupt browsing on transient network hiccups
      }
    },
    [enforceRemoteLogout]
  );

  const verifyExactDeviceLocation = useCallback(async (): Promise<{
    ok: boolean;
    location?: string;
    error?: string;
  }> => {
    const current = auth.currentUser;
    if (!current || typeof window === "undefined") {
      return { ok: false, error: "Please sign in first." };
    }
    if (!window.isSecureContext) {
      return {
        ok: false,
        error: "Location permission requires HTTPS. Please open afratechpoint.shop to verify exact location.",
      };
    }
    if (!("geolocation" in navigator)) {
      return { ok: false, error: "Location access is not supported on this browser." };
    }

    const sessionId = getOrCreateDeviceSessionId(current.uid);
    if (!sessionId) return { ok: false, error: "Unable to identify this device." };

    const requestPosition = (highAccuracy: boolean) =>
      new Promise<{ lat: number; lon: number } | { code: number; msg: string }>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
          (err) => resolve({ code: err.code, msg: err.message || "" }),
          {
            enableHighAccuracy: highAccuracy,
            timeout: highAccuracy ? 10000 : 12000,
            maximumAge: 60 * 1000,
          }
        );
      });

    // Call getCurrentPosition synchronously inside user click so iOS/Android/Desktop show the native prompt!
    let coords = await requestPosition(true);

    // Desktop PCs without GPS hardware sometimes fail highAccuracy -> fall back to Wi-Fi/network location
    if ("code" in coords && coords.code !== 1) {
      coords = await requestPosition(false);
    }

    if ("code" in coords) {
      if (coords.code === 1) {
        return {
          ok: false,
          error:
            "Location permission is blocked. Tap the lock/settings icon in your browser address bar → Location → Allow, then try again.",
        };
      }
      if (coords.code === 3) {
        return { ok: false, error: "Location request timed out. Please turn on device GPS/Location and try again." };
      }
      return { ok: false, error: "Could not detect your device location. Please ensure device Location is turned on." };
    }

    try {
      const [idToken, hints] = await Promise.all([
        current.getIdToken(),
        detectClientDeviceHints(),
      ]);
      const res = await fetch("/api/account/sessions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          sessionId,
          isPwa: hints.isPwa,
          modelHint: hints.modelHint,
          coordinates: coords,
          refreshLocation: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || "Failed to update location." };
      }
      return { ok: true, location: data.session?.location };
    } catch {
      return { ok: false, error: "Network error while updating location." };
    }
  }, []);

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

      // Register / verify this device session in background
      void syncDeviceSession(firebaseUser, "register");
    } else {
      setRole(null);
      setDisplayName(null);
      setPhotoURL(null);
      setCurrentSessionId(null);
    }
    setLoading(false);
  }, [syncDeviceSession]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (suppressAuthStateRef.current) {
        return;
      }
      await syncSignedInUser(firebaseUser);
    });
    return () => unsubscribe();
  }, [syncSignedInUser]);

  // Instant remote-logout detection when another device revokes this session
  useRealtime("sessions", () => {
    const current = auth.currentUser;
    if (current && !suppressAuthStateRef.current) {
      void syncDeviceSession(current, "check");
    }
  });

  // Periodic heartbeat & tab-focus check so even offline/backgrounded devices
  // are immediately signed out if remotely revoked
  useEffect(() => {
    if (!user) return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible" && auth.currentUser) {
        void syncDeviceSession(auth.currentUser, "register");
      }
    };
    const interval = setInterval(() => {
      if (document.visibilityState === "visible" && auth.currentUser) {
        void syncDeviceSession(auth.currentUser, "check");
      }
    }, 25000);

    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [user, syncDeviceSession]);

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
      // 1. Mark this device's session as logged out on the server and rotate its local ID
      try {
        const sidKey = getSessionStorageKey(currentUser.uid);
        const savedSid = localStorage.getItem(sidKey);
        if (savedSid && SESSION_ID_RE.test(savedSid)) {
          const idToken = await currentUser.getIdToken().catch(() => null);
          if (idToken) {
            await fetch("/api/account/sessions", {
              method: "DELETE",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({ sessionId: savedSid, selfLogout: true }),
            }).catch(() => {});
          }
        }
        localStorage.removeItem(sidKey);
      } catch {}

      // 2. Remove cached personal profile data from shared browser localStorage
      try {
        localStorage.removeItem(`afra_profile_${currentUser.uid}`);
      } catch {}

      // 3. Unregister active FCM push token on the server so another user on the same device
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

    setCurrentSessionId(null);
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
        currentSessionId,
        verifyExactDeviceLocation,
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
