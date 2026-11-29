import type { Metadata } from "next";
import { getAppUrl } from "@/lib/app-url";
import { safeJsonLdStringify } from "@/lib/security/validation";
import { STORE_FAQS } from "@/lib/llms-txt";
import { buildSocialOgImage } from "@/lib/og-image";

const contactOg = buildSocialOgImage({
  title: "Contact Us & Support",
  subtitle: "Reach Afra Tech Point for product inquiries, order help, and fast support.",
  shopUrl: getAppUrl(),
});

export const metadata: Metadata = {
  title: "Contact Us & Support",
  description:
    "Get in touch with Afra Tech Point. Have inquiries about gadgets, order status, or need customer assistance? We are here to help.",
  alternates: {
    canonical: "/contact",
  },
  openGraph: {
    title: "Contact Us & Support | Afra Tech Point",
    description:
      "Get in touch with Afra Tech Point for customer support, product inquiries, and assistance.",
    url: "/contact",
    images: [contactOg],
  },
  twitter: {
    card: "summary_large_image",
    title: "Contact Us & Support | Afra Tech Point",
    description:
      "Get in touch with Afra Tech Point for customer support, product inquiries, and assistance.",
    images: [contactOg.url],
  },
};

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const shopUrl = getAppUrl();
  const contactAndFaqLd = [
    {
      "@context": "https://schema.org",
      "@type": "ContactPage",
      name: "Contact Afra Tech Point",
      url: `${shopUrl}/contact`,
      description:
        "Contact Afra Tech Point customer support in Bangladesh for orders, shipping, returns, and product inquiries.",
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: STORE_FAQS.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.a,
        },
      })),
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdStringify(contactAndFaqLd),
        }}
      />
      {children}
    </>
  );
}
