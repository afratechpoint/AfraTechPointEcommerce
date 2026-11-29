// Server Component — no "use client" directive.
// This allows Next.js to SSR the page shell and bake the
// hero image URL into the initial HTML, so the browser can
// start fetching it immediately (before JS runs) → lower LCP.

export const dynamic = "force-dynamic";

import React from "react";
import type { Metadata } from "next";
import { storage } from "@/lib/storage";
import {
  getEnvAdSensePublisherId,
  isValidAdSensePublisherId,
  normalizeAdSensePublisherId,
} from "@/lib/adsense";
import HeroSlider from "@/components/HeroSlider";
import HomeNavWrapper from "@/components/HomeNavWrapper";
import ProductGrid from "@/components/ProductGrid";
import AdSenseSlot from "@/components/AdSenseSlot";
import Footer from "@/components/Footer";

export async function generateMetadata(): Promise<Metadata> {
  let publisherId = "";
  try {
    const settings = await storage.getSettings();
    const fromSettings = normalizeAdSensePublisherId(
      (settings as any)?.adsensePublisherId
    );
    if (isValidAdSensePublisherId(fromSettings)) {
      publisherId = fromSettings;
    }
  } catch {
    // Fallback to environment variable
  }
  if (!publisherId) {
    publisherId = getEnvAdSensePublisherId();
  }

  return publisherId
    ? {
        other: {
          "google-adsense-account": publisherId,
        },
      }
    : {};
}

export default async function Home() {
  // Fetch settings server-side.
  let banners: any[] = [];
  let adsenseEnabled = false;
  let adsensePublisherId = "";
  try {
    const settings = await storage.getSettings();
    banners = (settings as any)?.banners ?? [];
    adsenseEnabled = Boolean((settings as any)?.adsenseEnabled);
    const normalized = normalizeAdSensePublisherId(
      (settings as any)?.adsensePublisherId
    );
    adsensePublisherId = isValidAdSensePublisherId(normalized)
      ? normalized
      : getEnvAdSensePublisherId();
  } catch {
    banners = [];
    adsensePublisherId = getEnvAdSensePublisherId();
  }

  const showSsrAdSenseScript =
    adsenseEnabled && isValidAdSensePublisherId(adsensePublisherId);

  return (
    <div className="flex flex-col w-full min-h-screen">
      {showSsrAdSenseScript && (
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
            adsensePublisherId
          )}`}
          crossOrigin="anonymous"
        />
      )}

      {/* Semantic H1 for search engines & accessibility */}
      <h1 className="sr-only">
        Afra Tech Point - Best Online Tech & Gadget Shop in Bangladesh
      </h1>

      {/* Navigation Bar — full width edge-to-edge */}
      <HomeNavWrapper />

      {/* Hero Slider — full width edge-to-edge banner */}
      {banners.length > 0 && (
        <section className="w-full">
          <HeroSlider banners={banners} />
        </section>
      )}

      {/* Full Catalog Section */}
      <section className="w-full mt-4 md:mt-8">
        <ProductGrid />
      </section>

      {/* Optional Manual Home AdSense Slot (renders nothing unless configured) */}
      <div className="w-full max-w-[1800px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12">
        <AdSenseSlot slotKey="adsenseHomeSlot" />
      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
}
