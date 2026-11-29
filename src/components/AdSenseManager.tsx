"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useSettings } from "@/components/SettingsProvider";
import {
  getEnvAdSensePublisherId,
  isAdSenseAllowedPath,
  isValidAdSensePublisherId,
  normalizeAdSensePublisherId,
} from "@/lib/adsense";

/**
 * Safely manages Google AdSense verification meta tag and script loading on
 * allowed public storefront routes only. Never loads on /admin, /login,
 * /register, /cart, /checkout, or /account.
 */
export default function AdSenseManager() {
  const settings = useSettings();
  const pathname = usePathname();

  const publisherId =
    normalizeAdSensePublisherId(settings.adsensePublisherId) ||
    getEnvAdSensePublisherId();
  const hasValidPubId = isValidAdSensePublisherId(publisherId);
  const allowedRoute = isAdSenseAllowedPath(pathname);
  const enabled = Boolean(settings.adsenseEnabled);

  useEffect(() => {
    if (!allowedRoute || !hasValidPubId) return;

    // 1. Ensure verification <meta name="google-adsense-account"> exists in <head>
    const existingMeta = document.querySelector(
      'meta[name="google-adsense-account"]'
    ) as HTMLMetaElement | null;
    if (existingMeta) {
      if (existingMeta.content !== publisherId) {
        existingMeta.content = publisherId;
      }
    } else {
      const meta = document.createElement("meta");
      meta.name = "google-adsense-account";
      meta.content = publisherId;
      document.head.appendChild(meta);
    }

    // 2. Load AdSense script once when AdSense is explicitly enabled
    if (!enabled) return;

    const existingScript = document.querySelector(
      'script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]'
    );
    if (existingScript) return;

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      publisherId
    )}`;
    script.crossOrigin = "anonymous";
    script.setAttribute("data-afra-adsense", "true");
    document.head.appendChild(script);
  }, [allowedRoute, hasValidPubId, publisherId, enabled]);

  return null;
}
