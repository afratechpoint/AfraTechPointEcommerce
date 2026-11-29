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

function getInstalledKey(app: PwaAppKind) {
  return `afra_pwa_installed_${app}`;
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

export function detectPlatform(): {
  isIOS: boolean;
  isAndroid: boolean;
  isDesktop: boolean;
  isSafariIOS: boolean;
} {
  if (typeof navigator === "undefined") {
    return { isIOS: false, isAndroid: false, isDesktop: true, isSafariIOS: false };
  }
  const ua = navigator.userAgent || "";
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isSafariIOS = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return { isIOS, isAndroid, isDesktop: !isIOS && !isAndroid, isSafariIOS };
}

/**
 * Uses the W3C `navigator.getInstalledRelatedApps()` API (supported on Android Chrome)
 * to check at the OS level whether this exact PWA (Storefront or Admin) is already installed.
 */
async function checkOsInstalledRelatedApp(app: PwaAppKind): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string; id?: string }>>;
  };
  if (typeof nav.getInstalledRelatedApps !== "function") return false;

  try {
    const related = await nav.getInstalledRelatedApps();
    if (!Array.isArray(related) || related.length === 0) return false;
    const expectedPath = app === "admin" ? "/api/manifest/admin" : "/api/manifest/shop";
    return related.some(
      (entry) =>
        entry?.platform === "webapp" &&
        (!entry.url || entry.url.includes(expectedPath))
    );
  } catch {
    return false;
  }
}

export function usePwaInstall(app: PwaAppKind) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(true); // Start hidden to prevent hydration flash
  const [isAlreadyInstalled, setIsAlreadyInstalled] = useState(false);
  const [needsAdminScopeReload, setNeedsAdminScopeReload] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [timerReady, setTimerReady] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [platform, setPlatform] = useState({
    isIOS: false,
    isAndroid: false,
    isDesktop: true,
    isSafariIOS: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    const standalone = detectIsStandalone();
    const detectedPlatform = detectPlatform();
    setIsStandalone(standalone);
    setPlatform(detectedPlatform);

    // If running inside the installed standalone app right now, mark it installed persistently
    if (standalone) {
      try {
        localStorage.setItem(getInstalledKey(app), "1");
      } catch {}
      setIsAlreadyInstalled(true);
      return;
    }

    // Check previous dismissal state
    try {
      const dismissedAt = localStorage.getItem(getDismissKey(app));
      if (dismissedAt && Date.now() - Number(dismissedAt) < DISMISS_DURATION_MS) {
        setBannerDismissed(true);
      }
      if (localStorage.getItem(getInstalledKey(app)) === "1") {
        setIsAlreadyInstalled(true);
      }
    } catch {}

    // Keep <link rel="manifest"> and apple-touch-icon synced on SPA navigation
    const desiredManifest = app === "admin" ? "/api/manifest/admin" : "/api/manifest/shop";
    const desiredIcon = app === "admin" ? "/icons/admin-icon-192.png?v=2" : "/icons/shop-icon-192.png";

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

    // Register dedicated Service Worker for this app scope
    if ("serviceWorker" in navigator) {
      const swPath = app === "admin" ? "/pwa-admin-sw.js" : "/pwa-shop-sw.js";
      const swScope = app === "admin" ? "/admin" : "/";
      navigator.serviceWorker.register(swPath, { scope: swScope }).catch(() => {});
    }

    // Verify if the tab booted inside the matching manifest scope
    const bootPath = window.__pwaBootPath || window.location.pathname;
    const bootedInMatchingScope =
      app === "admin" ? bootPath.startsWith("/admin") : !bootPath.startsWith("/admin");

    setNeedsAdminScopeReload(app === "admin" && !bootedInMatchingScope);

    // Check OS-level installed apps via getInstalledRelatedApps() (Android Chrome)
    checkOsInstalledRelatedApp(app).then((osInstalled) => {
      if (cancelled) return;
      if (osInstalled) {
        setIsAlreadyInstalled(true);
        try {
          localStorage.setItem(getInstalledKey(app), "1");
        } catch {}
      }
    });

    // If Chromium already fired `beforeinstallprompt` before hydration, the app is DEFINITELY NOT installed!
    if (bootedInMatchingScope && window.__deferredPwaPrompt) {
      setDeferredPrompt(window.__deferredPwaPrompt);
      setIsAlreadyInstalled(false);
      try {
        localStorage.removeItem(getInstalledKey(app));
      } catch {}
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__deferredPwaPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
      // Browser confirmed this PWA is NOT installed (or was uninstalled) -> clear stale installed flag!
      setIsAlreadyInstalled(false);
      try {
        localStorage.removeItem(getInstalledKey(app));
      } catch {}
    };

    const onAppInstalled = () => {
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      setIsAlreadyInstalled(true);
      setShowManualGuide(false);
      try {
        localStorage.setItem(getInstalledKey(app), "1");
      } catch {}
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    const params = new URLSearchParams(window.location.search);
    const wantsAdminAutoInstall = app === "admin" && params.get("install_admin") === "1";

    const timer = setTimeout(
      () => {
        if (!cancelled) setTimerReady(true);
      },
      wantsAdminAutoInstall ? 300 : app === "admin" ? 1500 : 2200
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [app]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(getDismissKey(app), String(Date.now()));
    } catch {}
  }, [app]);

  const markAsInstalled = useCallback(() => {
    setIsAlreadyInstalled(true);
    setBannerDismissed(true);
    setShowManualGuide(false);
    try {
      localStorage.setItem(getInstalledKey(app), "1");
    } catch {}
  }, [app]);

  const triggerInstall = useCallback(async () => {
    if (typeof window === "undefined") return;

    // If user navigated via SPA from `/` -> `/admin`, do a clean reload on `/admin?install_admin=1`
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
          setIsAlreadyInstalled(true);
          setBannerDismissed(true);
          setShowManualGuide(false);
          try {
            localStorage.setItem(getInstalledKey(app), "1");
          } catch {}
        }
      } catch {
        setShowManualGuide(true);
      } finally {
        setInstalling(false);
      }
      return;
    }

    // iOS Safari (no beforeinstallprompt API) -> open crisp visual guide
    setShowManualGuide(true);
  }, [app, deferredPrompt]);

  /**
   * CORE ANTI-DUPLICATE RULE:
   * - If running in standalone app OR detected as already installed -> NEVER show install UI!
   * - On Android Chrome & Desktop Chrome/Edge: ONLY show install UI when the browser
   *   actually fires `beforeinstallprompt` (which Chrome strictly withholds when the app
   *   is ALREADY installed on the device!), OR when Admin needs a scope reload from `/` -> `/admin`.
   * - On iOS Safari (which never fires `beforeinstallprompt`): show when not standalone & not marked installed.
   */
  const isInstallableNow =
    !isStandalone &&
    !isAlreadyInstalled &&
    (Boolean(deferredPrompt) || platform.isIOS || needsAdminScopeReload);

  const bannerVisible = isInstallableNow && timerReady && !bannerDismissed;

  return {
    isStandalone,
    isAlreadyInstalled,
    isInstallableNow,
    canNativeInstall: Boolean(deferredPrompt),
    bannerVisible,
    showManualGuide,
    setShowManualGuide,
    installing,
    platform,
    dismissBanner,
    markAsInstalled,
    triggerInstall,
  };
}
