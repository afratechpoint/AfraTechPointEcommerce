"use client";

import { useState, useEffect, useCallback } from "react";

export type PwaAppKind = "shop" | "admin";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

declare global {
  interface Window {
    __deferredPwaPrompt?: BeforeInstallPromptEvent | null;
    __pwaBootPath?: string;
  }
}

const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getDismissKey(app: PwaAppKind) {
  return `afra_pwa_banner_dismissed_${app}`;
}

export function detectIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches === true ||
    window.matchMedia?.("(display-mode: minimal-ui)")?.matches === true ||
    (window.navigator as any)?.standalone === true ||
    document.referrer.startsWith("android-app://")
  );
}

export function detectPlatform(): { isIOS: boolean; isAndroid: boolean; isDesktop: boolean } {
  if (typeof navigator === "undefined") {
    return { isIOS: false, isAndroid: false, isDesktop: true };
  }
  const ua = navigator.userAgent || "";
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  return { isIOS, isAndroid, isDesktop: !isIOS && !isAndroid };
}

export function usePwaInstall(app: PwaAppKind) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true); // Start true to avoid hydration flash
  const [bannerVisible, setBannerVisible] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [platform, setPlatform] = useState({ isIOS: false, isAndroid: false, isDesktop: true });

  // Register dedicated Service Worker & ensure active manifest link matches `app`
  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone = detectIsStandalone();
    setIsStandalone(standalone);
    setPlatform(detectPlatform());

    // Keep <link rel="manifest"> and apple-touch-icon synced on SPA navigation
    const desiredManifest = app === "admin" ? "/api/manifest/admin" : "/api/manifest/shop";
    const desiredIcon = app === "admin" ? "/icons/admin-icon-192.png" : "/icons/shop-icon-192.png";

    let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!manifestLink) {
      manifestLink = document.createElement("link");
      manifestLink.rel = "manifest";
      document.head.appendChild(manifestLink);
    }
    if (manifestLink.getAttribute("href") !== desiredManifest) {
      manifestLink.setAttribute("href", desiredManifest);
    }

    const appleLinks = document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    appleLinks.forEach((lnk) => {
      if (lnk.getAttribute("href") !== desiredIcon) {
        lnk.setAttribute("href", desiredIcon);
      }
    });

    // Register dedicated SW for this app scope
    if ("serviceWorker" in navigator) {
      const swPath = app === "admin" ? "/pwa-admin-sw.js" : "/pwa-shop-sw.js";
      const swScope = app === "admin" ? "/admin" : "/";
      navigator.serviceWorker
        .register(swPath, { scope: swScope })
        .catch(() => {});
    }

    // Grab early-captured prompt if it matches this app's boot scope
    const bootPath = window.__pwaBootPath || window.location.pathname;
    const bootedInMatchingScope =
      app === "admin" ? bootPath.startsWith("/admin") : !bootPath.startsWith("/admin");

    if (bootedInMatchingScope && window.__deferredPwaPrompt) {
      setDeferredPrompt(window.__deferredPwaPrompt);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredPwaPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const onAppInstalled = () => {
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsStandalone(true);
      setBannerVisible(false);
      setShowManualGuide(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    // Check if redirected specifically to install Admin App in its dedicated manifest scope
    const params = new URLSearchParams(window.location.search);
    const wantsAdminAutoInstall = app === "admin" && params.get("install_admin") === "1";

    if (!standalone) {
      let isDismissed = false;
      try {
        const raw = localStorage.getItem(getDismissKey(app));
        if (raw && Date.now() - Number(raw) < DISMISS_DURATION_MS) {
          isDismissed = true;
        }
      } catch {}

      if (wantsAdminAutoInstall) {
        setBannerVisible(true);
      } else if (!isDismissed) {
        const timer = setTimeout(() => {
          setBannerVisible(true);
        }, app === "admin" ? 1500 : 2500);
        return () => {
          clearTimeout(timer);
          window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
          window.removeEventListener("appinstalled", onAppInstalled);
        };
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [app]);

  const dismissBanner = useCallback(() => {
    setBannerVisible(false);
    try {
      localStorage.setItem(getDismissKey(app), String(Date.now()));
    } catch {}
  }, [app]);

  const triggerInstall = useCallback(async () => {
    if (typeof window === "undefined") return;

    // If user navigated via SPA from `/` -> `/admin`, do a clean hard load on `/admin?install_admin=1`
    // so Chrome/Android boots directly with `/api/manifest/admin` and installs the separate Admin App!
    const bootPath = window.__pwaBootPath || window.location.pathname;
    if (app === "admin" && !bootPath.startsWith("/admin")) {
      window.location.href = "/admin?install_admin=1";
      return;
    }

    const activePrompt = deferredPrompt || window.__deferredPwaPrompt;
    if (activePrompt) {
      setInstalling(true);
      try {
        await activePrompt.prompt();
        const choice = await activePrompt.userChoice;
        if (choice.outcome === "accepted") {
          window.__deferredPwaPrompt = null;
          setDeferredPrompt(null);
          setBannerVisible(false);
          setShowManualGuide(false);
        }
      } catch {
        setShowManualGuide(true);
      } finally {
        setInstalling(false);
      }
      return;
    }

    // iOS Safari or browsers where native prompt hasn't fired yet -> open visual guide
    setShowManualGuide(true);
  }, [app, deferredPrompt]);

  return {
    isStandalone,
    canNativeInstall: Boolean(deferredPrompt),
    bannerVisible,
    showManualGuide,
    setShowManualGuide,
    installing,
    platform,
    dismissBanner,
    triggerInstall,
  };
}
