// Server Component — no "use client" directive.
// This allows Next.js to SSR the page shell and bake the
// hero image URL into the initial HTML, so the browser can
// start fetching it immediately (before JS runs) → lower LCP.

export const dynamic = "force-dynamic";

import React from "react";
import type { Metadata } from "next";
import { storage } from "@/lib/storage";
import { isProductOutOfStock, sanitizePublicProduct } from "@/lib/inventory";
import { getAppUrl } from "@/lib/app-url";
import { safeJsonLdStringify } from "@/lib/security/validation";
import { buildSocialOgImage } from "@/lib/og-image";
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
  const shopUrl = getAppUrl();
  let publisherId = "";
  let storeName = "Afra Tech Point";
  let shortDescription =
    "Afra Tech Point - Your premier destination in Bangladesh for authentic smartphones, smartwatches, wireless earbuds, and cutting-edge tech gadgets with fast home delivery.";
  let heroBannerUrl: string | undefined;

  try {
    const settings = await storage.getSettings();
    if (settings?.storeName) storeName = settings.storeName;
    if (settings?.shortDescription) shortDescription = settings.shortDescription;
    if (Array.isArray(settings?.banners) && settings.banners[0]?.imageUrl) {
      heroBannerUrl = settings.banners[0].imageUrl;
    }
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

  const homeOg = buildSocialOgImage({
    rawImageUrl: heroBannerUrl,
    title: `${storeName} | Best Online Tech & Gadget Shop`,
    subtitle: shortDescription,
    shopUrl,
  });

  return {
    openGraph: {
      type: "website",
      siteName: storeName,
      title: `${storeName} | Best Online Tech & Gadget Shop in Bangladesh`,
      description: shortDescription,
      url: shopUrl,
      images: [homeOg],
    },
    twitter: {
      card: "summary_large_image",
      title: `${storeName} | Best Online Tech & Gadget Shop in Bangladesh`,
      description: shortDescription,
      images: [homeOg.url],
    },
    ...(publisherId
      ? {
          other: {
            "google-adsense-account": publisherId,
          },
        }
      : {}),
  };
}

export default async function Home() {
  const shopUrl = getAppUrl();
  let settings: any = {};
  let banners: any[] = [];
  let publicProducts: any[] = [];
  let adsenseEnabled = false;
  let adsensePublisherId = "";

  try {
    const [rawSettings, rawProducts] = await Promise.all([
      storage.getSettings(),
      storage.getProducts(),
    ]);
    settings = rawSettings || {};
    banners = settings?.banners ?? [];
    adsenseEnabled = Boolean(settings?.adsenseEnabled);
    const normalized = normalizeAdSensePublisherId(settings?.adsensePublisherId);
    adsensePublisherId = isValidAdSensePublisherId(normalized)
      ? normalized
      : getEnvAdSensePublisherId();

    if (Array.isArray(rawProducts)) {
      publicProducts = JSON.parse(
        JSON.stringify(rawProducts.map((p: any) => sanitizePublicProduct(p)))
      );
    }
  } catch {
    banners = [];
    publicProducts = [];
    adsensePublisherId = getEnvAdSensePublisherId();
  }

  const showSsrAdSenseScript =
    adsenseEnabled && isValidAdSensePublisherId(adsensePublisherId);

  const sameAs = Array.isArray(settings?.socialLinks)
    ? settings.socialLinks
        .map((s: any) => String(s?.url || "").trim())
        .filter((u: string) => /^https?:\/\//i.test(u))
    : [];

  const logoRaw = String(settings?.logoUrl || "/logo.png");
  const logoAbs = logoRaw.startsWith("http")
    ? logoRaw
    : `${shopUrl}${logoRaw.startsWith("/") ? "" : "/"}${logoRaw}`;

  const homeStructuredData = [
    {
      "@context": "https://schema.org",
      "@type": "OnlineStore",
      name: settings?.storeName || "Afra Tech Point",
      alternateName: ["AfraTechPoint", "আফরা টেক পয়েন্ট"],
      url: shopUrl,
      logo: logoAbs,
      description:
        settings?.shortDescription ||
        "Bangladesh's trusted online tech and gadget shop for authentic smartwatches, wireless earbuds, power banks, accessories, and instant digital products.",
      email: settings?.contactEmail || "afratechpoint@gmail.com",
      telephone: settings?.contactPhone || "+880 1974-722102",
      address: {
        "@type": "PostalAddress",
        addressCountry: "BD",
        addressLocality: "Dhaka",
        streetAddress: settings?.contactAddress || "Dhaka, Bangladesh",
      },
      areaServed: {
        "@type": "Country",
        name: "Bangladesh",
      },
      currenciesAccepted: "BDT",
      paymentAccepted: "Cash on Delivery, bKash, Nagad, Rocket",
      ...(sameAs.length > 0 ? { sameAs } : {}),
    },
    ...(publicProducts.length > 0
      ? [
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: `${settings?.storeName || "Afra Tech Point"} Featured Products`,
            numberOfItems: publicProducts.length,
            itemListElement: publicProducts.slice(0, 40).map((p: any, idx: number) => {
              const price = Number(p.salePrice || p.regularPrice || p.price || 0);
              const img = p.image
                ? String(p.image).startsWith("http")
                  ? p.image
                  : `${shopUrl}${String(p.image).startsWith("/") ? "" : "/"}${p.image}`
                : logoAbs;
              return {
                "@type": "ListItem",
                position: idx + 1,
                url: `${shopUrl}/shop/${p.id}`,
                item: {
                  "@type": "Product",
                  name: p.name,
                  image: img,
                  url: `${shopUrl}/shop/${p.id}`,
                  category: p.category || "Tech Gadgets",
                  offers: {
                    "@type": "Offer",
                    priceCurrency: "BDT",
                    price,
                    availability: isProductOutOfStock(p)
                      ? "https://schema.org/OutOfStock"
                      : "https://schema.org/InStock",
                  },
                },
              };
            }),
          },
        ]
      : []),
  ];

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

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify(homeStructuredData),
        }}
      />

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
        <ProductGrid initialProducts={publicProducts} />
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
