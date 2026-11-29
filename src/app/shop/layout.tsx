import type { Metadata } from "next";
import { getAppUrl } from "@/lib/app-url";
import { buildSocialOgImage } from "@/lib/og-image";

// Always render the shop on demand so category/pricing changes and layout
// fixes aren't stuck in a cached static payload.
export const dynamic = "force-dynamic";

const shopOg = buildSocialOgImage({
  title: "All Products & Tech Gadgets",
  subtitle: "Explore authentic gadgets, accessories, and digital essentials in Bangladesh.",
  shopUrl: getAppUrl(),
});

export const metadata: Metadata = {
  title: {
    default: "All Products & Gadgets | Afra Tech Point",
    template: "%s | Afra Tech Point",
  },
  description:
    "Explore authentic wireless earbuds, smartwatches, power banks, and modern electronic accessories at Afra Tech Point. Best prices in Bangladesh with fast cash on delivery.",
  keywords: [
    "buy tech gadgets bd",
    "smartwatch price in bangladesh",
    "wireless earbuds shop",
    "electronics store dhaka",
    "afra tech point shop",
    "online gadget shop bangladesh",
  ],
  alternates: {
    canonical: "/shop",
  },
  openGraph: {
    title: "All Products & Gadgets | Afra Tech Point",
    description:
      "Explore authentic wireless earbuds, smartwatches, power banks, and modern electronic accessories at Afra Tech Point.",
    url: "/shop",
    images: [shopOg],
  },
  twitter: {
    card: "summary_large_image",
    title: "All Products & Gadgets | Afra Tech Point",
    description:
      "Explore authentic wireless earbuds, smartwatches, power banks, and modern electronic accessories at Afra Tech Point.",
    images: [shopOg.url],
  },
};

export default function ShopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
