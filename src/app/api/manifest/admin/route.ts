import { NextRequest, NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";

export async function GET(request?: NextRequest) {
  const appUrl = getAppUrl();
  const reqOrigin = request?.nextUrl?.origin;
  const manifestUrls = Array.from(
    new Set([
      ...(reqOrigin ? [`${reqOrigin}/api/manifest/admin`] : []),
      `${appUrl}/api/manifest/admin`,
    ])
  );
  const manifest = {
    name: "Afra Tech Admin",
    short_name: "Afra Admin",
    description:
      "Dedicated Admin Panel app for managing Afra Tech Point orders, products, inventory, and customers.",
    id: "/admin",
    start_url: "/admin?source=pwa",
    scope: "/admin",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#0f1115",
    theme_color: "#000000",
    orientation: "any",
    prefer_related_applications: false,
    related_applications: manifestUrls.map((url) => ({
      platform: "webapp",
      url,
    })),
    icons: [
      {
        src: "/icons/admin-icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/admin-icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/admin-icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/admin-icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Orders",
        short_name: "Orders",
        url: "/admin/orders",
        icons: [{ src: "/icons/admin-icon-192.png?v=2", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Virtual Orders",
        short_name: "Virtual",
        url: "/admin/orders?section=virtual",
        icons: [{ src: "/icons/admin-icon-192.png?v=2", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Inventory",
        short_name: "Inventory",
        url: "/admin/inventory",
        icons: [{ src: "/icons/admin-icon-192.png?v=2", sizes: "192x192", type: "image/png" }],
      },
    ],
    categories: ["business", "productivity"],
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
