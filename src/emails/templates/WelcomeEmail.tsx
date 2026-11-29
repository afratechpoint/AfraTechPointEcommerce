import { Text, Section, Link, Hr } from "@react-email/components";
import * as React from "react";
import { getShopUrl } from "../utils";
import { BaseLayout } from "../components/Layout";
import { PrimaryButton } from "../components/Button";

interface WelcomeEmailProps {
  customerName: string;
  logoUrl?: string;
  shopUrl?: string;
}

export default function WelcomeEmail({
  customerName,
  logoUrl,
  shopUrl: propShop,
}: WelcomeEmailProps) {
  const shopUrl = propShop || getShopUrl();

  const highlights = [
    {
      title: "Faster checkout",
      desc: "Save your shipping details for seamless ordering on future purchases.",
    },
    {
      title: "Real-time order tracking",
      desc: "Follow every order from confirmation to delivery in your account dashboard.",
    },
    {
      title: "Authentic products & support",
      desc: "Shop verified tech essentials backed by responsive customer support.",
    },
  ];

  return (
    <BaseLayout
      previewText={`Welcome to Afra Tech Point, ${customerName}`}
      accentColor="#111827"
      accentLabel="Welcome"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      <Section style={{ marginBottom: "24px" }}>
        <Text style={heading}>Welcome to Afra Tech Point</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>, thank you for creating an account with us. Your profile is now active and ready to use.
        </Text>
      </Section>

      {/* Clean Feature List */}
      <Section style={listCard}>
        {highlights.map((item, idx) => (
          <React.Fragment key={item.title}>
            <Section style={{ padding: "12px 0" }}>
              <Text style={itemTitle}>{item.title}</Text>
              <Text style={itemDesc}>{item.desc}</Text>
            </Section>
            {idx < highlights.length - 1 && <Hr style={itemDivider} />}
          </React.Fragment>
        ))}
      </Section>

      <Section>
        <PrimaryButton href={shopUrl} color="#111827" fullWidth>
          Browse the Store
        </PrimaryButton>
        <Text style={helperNote}>
          Need help getting started?{" "}
          <Link href={`${shopUrl}/contact`} style={inlineLink}>
            Contact our support team
          </Link>
        </Text>
      </Section>
    </BaseLayout>
  );
}

/* ── Styles ──────────────────────────────────────────────────────────── */

const heading: React.CSSProperties = {
  fontSize: "22px",
  fontWeight: "700",
  color: "#111827",
  letterSpacing: "-0.02em",
  lineHeight: "30px",
  margin: "0 0 10px",
};

const paragraph: React.CSSProperties = {
  fontSize: "14px",
  color: "#4b5563",
  lineHeight: "22px",
  margin: "0",
};

const listCard: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "6px 20px",
  marginBottom: "24px",
};

const itemTitle: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: "600",
  color: "#111827",
  margin: "0 0 2px",
  lineHeight: "18px",
};

const itemDesc: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: "0",
  lineHeight: "19px",
};

const itemDivider: React.CSSProperties = {
  borderColor: "#e4e4e7",
  margin: "0",
};

const helperNote: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  textAlign: "center" as const,
  margin: "14px 0 0",
  lineHeight: "18px",
};

const inlineLink: React.CSSProperties = {
  color: "#111827",
  fontWeight: "600",
  textDecoration: "underline",
};
