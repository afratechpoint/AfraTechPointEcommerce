import type { Metadata } from "next";
import { getAppUrl } from "@/lib/app-url";
import { buildSocialOgImage } from "@/lib/og-image";

const termsOg = buildSocialOgImage({
  title: "Terms of Service & Policies",
  subtitle: "Pricing in BDT, payment options, delivery, and 7-day return policies.",
  shopUrl: getAppUrl(),
});

export const metadata: Metadata = {
  title: "Terms of Service & Policies",
  description:
    "Read the terms of service, warranty, replacement and delivery policies of Afra Tech Point.",
  alternates: {
    canonical: "/terms",
  },
  openGraph: {
    title: "Terms of Service & Policies | Afra Tech Point",
    description:
      "Read the terms of service, warranty, replacement and delivery policies of Afra Tech Point.",
    url: "/terms",
    images: [termsOg],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Service & Policies | Afra Tech Point",
    description:
      "Read the terms of service, warranty, replacement and delivery policies of Afra Tech Point.",
    images: [termsOg.url],
  },
};

export default function TermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
