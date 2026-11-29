// ── Product Detail Page — Server Wrapper ──────────────────────
// This server component exists solely to generate dynamic OG/Twitter
// metadata for each product, so that Facebook, WhatsApp, Twitter, etc.
// can show the product image and title when the link is shared.
//
// The actual UI is rendered by ProductDetailClient (a client component).

export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Suspense } from "react";
import ProductDetailClient from "./ProductDetailClient";
import PremiumLoader from "@/components/PremiumLoader";
import { storage } from "@/lib/storage";
import { isProductOutOfStock, sanitizePublicProduct } from "@/lib/inventory";
import { getAppUrl } from "@/lib/app-url";
import { safeJsonLdStringify } from "@/lib/security/validation";
import { buildSocialOgImage } from "@/lib/og-image";

const SHOP_URL = getAppUrl();

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const product = await storage.getProductById(id);
    if (!product) throw new Error("Not found");

    const title = product.name || "Product";
    const settings = await storage.getSettings();
    const siteName = settings.storeName || "Afra Tech Point";

    const description =
      product.description?.substring(0, 160) ||
      `Buy ${product.name} at the best price.`;
    const price =
      product.salePrice ?? product.regularPrice ?? product.price ?? 0;
    const currency = "BDT";

    // Build a guaranteed 1200x630 (1.91:1) landscape JPEG/PNG social card
    // so Facebook/WhatsApp/X ALWAYS display the full-width large link preview.
    const ogImg = buildSocialOgImage({
      rawImageUrl: product.image,
      title,
      subtitle: description,
      price: price > 0 ? `৳${Number(price).toFixed(0)}` : undefined,
      shopUrl: SHOP_URL,
    });

    return {
      title,
      description,
      keywords: [
        title,
        `${title} price in bangladesh`,
        `${title} bd`,
        product.category || "Gadgets",
        "Afra Tech Point",
        "buy online bangladesh",
        "authentic gadgets bd",
      ],
      alternates: {
        canonical: `${SHOP_URL}/shop/${id}`,
      },
      openGraph: {
        type: "website",
        siteName,
        title: `${title} | ${siteName}`,
        description,
        url: `${SHOP_URL}/shop/${id}`,
        images: [ogImg],
      },
      twitter: {
        card: "summary_large_image",
        title: `${title} | ${siteName}`,
        description,
        images: [ogImg.url],
      },
      other: {
        // Rich product snippet for Facebook / WhatsApp / Google
        "og:price:amount": String(price),
        "og:price:currency": currency,
      },
    };
  } catch (err) {
    console.error("[generateMetadata] Error:", err);
    const fallbackOg = buildSocialOgImage({
      title: "Afra Tech Point",
      subtitle: "Shop electronics & gadgets at Afra Tech Point.",
      shopUrl: SHOP_URL,
    });
    // Fallback metadata if product lookup fails
    return {
      title: "Product",
      description: "Shop electronics at Afra Tech Point.",
      alternates: {
        canonical: `${SHOP_URL}/shop/${id}`,
      },
      openGraph: {
        title: "Afra Tech Point",
        description: "Shop electronics at Afra Tech Point.",
        images: [fallbackOg],
      },
    };
  }
}

export default async function ProductDetailPage({ params }: Props) {
  const { id } = await params;
  let product: any = null;
  let settings: any = {};
  let reviewsList: any[] = [];
  try {
    const [rawProduct, rawSettings] = await Promise.all([
      storage.getProductById(id),
      storage.getSettings().catch(() => ({})),
    ]);
    product = rawProduct;
    settings = rawSettings || {};
    if (product) {
      const reviewStats = await storage.getProductReviews(id);
      reviewsList = Array.isArray(reviewStats.reviews) ? reviewStats.reviews : [];
      product = {
        ...product,
        rating: reviewStats.averageRating,
        reviewCount: reviewStats.reviewCount,
      };
    }
  } catch (e) {
    // Client component handles not found state gracefully
  }

  let jsonLd: any = null;
  let breadcrumbLd: any = null;

  if (product) {
    const price = product.salePrice ?? product.regularPrice ?? product.price ?? 0;
    const isOutOfStock = isProductOutOfStock(product);
    const isDigital = product.productKind === "virtual";
    const deliveryCharge = Math.max(0, Number(settings?.deliveryCharge || 0));

    let mainImage = product.image || `${SHOP_URL}/logo.png`;
    if (mainImage && !mainImage.startsWith("http")) {
      mainImage = `${SHOP_URL}${mainImage.startsWith("/") ? "" : "/"}${mainImage}`;
    }

    const allImages: string[] = [mainImage];
    if (Array.isArray(product.images)) {
      product.images.forEach((img: string) => {
        if (img) {
          const fullImg = img.startsWith("http") ? img : `${SHOP_URL}${img.startsWith("/") ? "" : "/"}${img}`;
          if (!allImages.includes(fullImg)) allImages.push(fullImg);
        }
      });
    }

    const additionalProperty = Array.isArray(product.specifications)
      ? product.specifications
          .filter((s: any) => s?.label && s?.value)
          .slice(0, 30)
          .map((s: any) => ({
            "@type": "PropertyValue",
            name: String(s.label).trim(),
            value: String(s.value).trim(),
          }))
      : [];

    const structuredReviews = reviewsList
      .filter((r: any) => r?.comment && Number(r?.rating) >= 1)
      .slice(0, 10)
      .map((r: any) => ({
        "@type": "Review",
        author: {
          "@type": "Person",
          name: String(r.userName || "Verified Customer"),
        },
        reviewRating: {
          "@type": "Rating",
          ratingValue: Number(r.rating),
          bestRating: 5,
          worstRating: 1,
        },
        reviewBody: String(r.comment),
        ...(r.createdAt
          ? { datePublished: String(r.createdAt).split("T")[0] }
          : {}),
      }));

    jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      image: allImages,
      description: product.description || `Buy ${product.name} at Afra Tech Point Bangladesh.`,
      sku: product.id,
      category: product.category || "Tech Gadgets",
      brand: {
        "@type": "Brand",
        name: product.brand || "Afra Tech Point",
      },
      ...(additionalProperty.length > 0 ? { additionalProperty } : {}),
      offers: {
        "@type": "Offer",
        url: `${SHOP_URL}/shop/${id}`,
        priceCurrency: "BDT",
        price: Number(price),
        priceValidUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        itemCondition: "https://schema.org/NewCondition",
        availability: isOutOfStock ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        seller: {
          "@type": "Organization",
          name: settings?.storeName || "Afra Tech Point",
        },
        ...(!isDigital
          ? {
              shippingDetails: {
                "@type": "OfferShippingDetails",
                shippingRate: {
                  "@type": "MonetaryAmount",
                  value: deliveryCharge,
                  currency: "BDT",
                },
                shippingDestination: {
                  "@type": "DefinedRegion",
                  addressCountry: "BD",
                },
                deliveryTime: {
                  "@type": "ShippingDeliveryTime",
                  handlingTime: {
                    "@type": "QuantitativeValue",
                    minValue: 0,
                    maxValue: 1,
                    unitCode: "DAY",
                  },
                  transitTime: {
                    "@type": "QuantitativeValue",
                    minValue: 1,
                    maxValue: 3,
                    unitCode: "DAY",
                  },
                },
              },
              hasMerchantReturnPolicy: {
                "@type": "MerchantReturnPolicy",
                applicableCountry: "BD",
                returnPolicyCategory:
                  "https://schema.org/MerchantReturnFiniteReturnWindow",
                merchantReturnDays: 7,
                returnMethod: "https://schema.org/ReturnByMail",
                returnFees: "https://schema.org/FreeReturn",
              },
            }
          : {
              hasMerchantReturnPolicy: {
                "@type": "MerchantReturnPolicy",
                applicableCountry: "BD",
                returnPolicyCategory:
                  "https://schema.org/MerchantReturnNotPermitted",
              },
            }),
      },
      ...(Number(product.reviewCount) > 0 && Number(product.rating) > 0
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: Number(product.rating).toFixed(1),
              reviewCount: Number(product.reviewCount),
              bestRating: 5,
              worstRating: 1,
            },
          }
        : {}),
      ...(structuredReviews.length > 0 ? { review: structuredReviews } : {}),
    };

    breadcrumbLd = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: SHOP_URL,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Shop",
          item: `${SHOP_URL}/shop`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: product.category || "Gadgets",
          item: `${SHOP_URL}/shop?category=${encodeURIComponent(product.category || "All")}`,
        },
        {
          "@type": "ListItem",
          position: 4,
          name: product.name,
          item: `${SHOP_URL}/shop/${id}`,
        },
      ],
    };
  }

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(jsonLd) }}
        />
      )}
      {breadcrumbLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(breadcrumbLd) }}
        />
      )}
      <Suspense fallback={<PremiumLoader />}>
        <ProductDetailClient
          initialProduct={product ? JSON.parse(JSON.stringify(sanitizePublicProduct(product))) : null}
        />
      </Suspense>
    </>
  );
}
