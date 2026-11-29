"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useSettings } from "@/components/SettingsProvider";
import {
  getEnvAdSensePublisherId,
  isAdSenseAllowedPath,
  isValidAdSensePublisherId,
  isValidAdSenseSlotId,
  normalizeAdSensePublisherId,
} from "@/lib/adsense";
import { cn } from "@/lib/utils";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export type AdSenseSlotKey =
  | "adsenseHomeSlot"
  | "adsenseShopSlot"
  | "adsenseProductSlot";

interface AdSenseSlotProps {
  slotKey: AdSenseSlotKey;
  className?: string;
}

/**
 * Renders a responsive Google AdSense display unit ONLY when:
 * 1. Current route is an allowed public storefront page
 * 2. AdSense is enabled in Admin Settings
 * 3. A valid ca-pub-XXXXXXXXXXXXXXXX Publisher ID is configured
 * 4. A valid numeric Ad Unit Slot ID is configured for this placement
 *
 * Otherwise renders `null` with zero blank space.
 */
export default function AdSenseSlot({ slotKey, className }: AdSenseSlotProps) {
  const settings = useSettings();
  const pathname = usePathname();
  const pushedKeyRef = useRef<string | null>(null);

  const publisherId =
    normalizeAdSensePublisherId(settings.adsensePublisherId) ||
    getEnvAdSensePublisherId();
  const slotId = String(settings[slotKey] || "").trim();

  const shouldRender =
    Boolean(settings.adsenseEnabled) &&
    isAdSenseAllowedPath(pathname) &&
    isValidAdSensePublisherId(publisherId) &&
    isValidAdSenseSlotId(slotId);

  const renderKey = `${publisherId}:${slotId}:${pathname}`;

  useEffect(() => {
    if (!shouldRender) return;
    if (pushedKeyRef.current === renderKey) return;
    pushedKeyRef.current = renderKey;

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ignore AdSense push errors (e.g., ad blockers or duplicate strict-mode pushes)
    }
  }, [shouldRender, renderKey]);

  if (!shouldRender) return null;

  return (
    <aside
      aria-label="Advertisement"
      className={cn("w-full my-6", className)}
    >
      <div className="w-full rounded-2xl border border-gray-100 bg-white/80 p-3 sm:p-4 text-center overflow-hidden">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-400 mb-2">
          Advertisement
        </p>
        <ins
          key={renderKey}
          className="adsbygoogle"
          style={{ display: "block" }}
          data-ad-client={publisherId}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
