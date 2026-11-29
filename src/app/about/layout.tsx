import type { Metadata } from "next";
import { getAppUrl } from "@/lib/app-url";
import { safeJsonLdStringify } from "@/lib/security/validation";
import { buildSocialOgImage } from "@/lib/og-image";

const aboutOg = buildSocialOgImage({
  title: "About Afra Tech Point",
  subtitle: "Everyday tech, curated with care and delivered across Bangladesh.",
  shopUrl: getAppUrl(),
});

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about Afra Tech Point - Bangladesh's trusted online destination for authentic tech products, innovative gadgets, and customer-first support.",
  alternates: {
    canonical: "/about",
  },
  openGraph: {
    title: "About Us | Afra Tech Point",
    description:
      "Learn about Afra Tech Point - Bangladesh's trusted online destination for authentic tech products and innovative gadgets.",
    url: "/about",
    images: [aboutOg],
  },
  twitter: {
    card: "summary_large_image",
    title: "About Us | Afra Tech Point",
    description:
      "Learn about Afra Tech Point - Bangladesh's trusted online destination for authentic tech products and innovative gadgets.",
    images: [aboutOg.url],
  },
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const shopUrl = getAppUrl();
  const aboutLd = {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    name: "About Afra Tech Point",
    url: `${shopUrl}/about`,
    description:
      "Afra Tech Point is a Bangladesh-based online tech and gadget shop offering authentic electronics, smartwatches, wireless audio, and instant digital products with nationwide delivery.",
    mainEntity: {
      "@type": "Organization",
      name: "Afra Tech Point",
      url: shopUrl,
      foundingDate: "2024",
      areaServed: {
        "@type": "Country",
        name: "Bangladesh",
      },
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(aboutLd) }}
      />
      {children}
    </>
  );
}
