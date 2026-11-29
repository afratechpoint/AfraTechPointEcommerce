import { NextRequest, NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";

export async function GET(request?: NextRequest) {
  const appUrl = getAppUrl();
  const reqOrigin = request?.nextUrl?.origin;
  const manifestUrls = Array.from(
    new Set([
      ...(reqOrigin ? [`${reqOrigin}/api/manifest/shop`] : []),
      `${appUrl}/api/manifest/shop`,
    ])
  );
  const manifest = {
    name: "Afra Tech Point",
    short_name: "Afra Tech",
    description:
      "Shop authentic smartphones, smartwatches, earbuds, gadgets & digital products at Afra Tech Point.",
    id: "/",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#ffffff",
    theme_color: "#111111",
    orientation: "any",
    prefer_related_applications: false,
    related_applications: manifestUrls.map((url) => ({
      platform: "webapp",
      url,
    })),
    icons: [
      {
        src: "/icons/shop-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/shop-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/shop-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/shop-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Browse Shop",
        short_name: "Shop",
        url: "/shop",
        icons: [{ src: "/icons/shop-icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "My Orders",
        short_name: "Orders",
        url: "/account?tab=orders",
        icons: [{ src: "/icons/shop-icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Shopping Cart",
        short_name: "Cart",
        url: "/cart",
        icons: [{ src: "/icons/shop-icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    categories: ["shopping", "lifestyle"],
    lang: "en",
    dir: "ltr",
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
