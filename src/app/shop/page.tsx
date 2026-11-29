export const dynamic = "force-dynamic";

import React, { Suspense } from "react";
import { storage } from "@/lib/storage";
import { isProductOutOfStock, sanitizePublicProduct } from "@/lib/inventory";
import { getAppUrl } from "@/lib/app-url";
import { safeJsonLdStringify } from "@/lib/security/validation";
import PremiumLoader from "@/components/PremiumLoader";
import ShopClient, { type ShopProduct } from "./ShopClient";

export default async function ShopPage() {
  const shopUrl = getAppUrl();
  let publicProducts: ShopProduct[] = [];

  try {
    const rawProducts = await storage.getProducts();
    if (Array.isArray(rawProducts)) {
      publicProducts = JSON.parse(
        JSON.stringify(rawProducts.map((p: any) => sanitizePublicProduct(p)))
      );
    }
  } catch {
    publicProducts = [];
  }

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "All Products & Tech Gadgets — Afra Tech Point",
    description:
      "Browse authentic smartwatches, wireless earbuds, power banks, accessories, and digital products at Afra Tech Point Bangladesh.",
    url: `${shopUrl}/shop`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: publicProducts.length,
      itemListElement: publicProducts.slice(0, 60).map((p, index) => {
        const price = Number(p.salePrice || p.regularPrice || p.price || 0);
        const img = p.image
          ? p.image.startsWith("http")
            ? p.image
            : `${shopUrl}${p.image.startsWith("/") ? "" : "/"}${p.image}`
          : `${shopUrl}/logo.png`;
        return {
          "@type": "ListItem",
          position: index + 1,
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
              availability: isProductOutOfStock(p as any)
                ? "https://schema.org/OutOfStock"
                : "https://schema.org/InStock",
            },
          },
        };
      }),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: shopUrl },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${shopUrl}/shop` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify([collectionLd, breadcrumbLd]),
        }}
      />
      <Suspense fallback={<PremiumLoader />}>
        <ShopClient initialProducts={publicProducts} />
      </Suspense>
    </>
  );
}
