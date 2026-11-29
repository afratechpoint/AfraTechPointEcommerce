import { Text, Section, Link } from "@react-email/components";
import * as React from "react";
import { getShopUrl } from "../utils";
import { BaseLayout } from "../components/Layout";
import { PrimaryButton } from "../components/Button";

interface EmailVerificationProps {
  customerName: string;
  verificationLink: string;
  logoUrl?: string;
  shopUrl?: string;
}

export default function EmailVerification({
  customerName,
  verificationLink,
  logoUrl,
  shopUrl: propShop,
}: EmailVerificationProps) {
  const shopUrl = propShop || getShopUrl();

  return (
    <BaseLayout
      previewText="Verify your email address — Afra Tech Point"
      accentColor="#111827"
      accentLabel="Verification"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      <Section style={{ marginBottom: "24px" }}>
        <Text style={heading}>Verify your email address</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>, please confirm your email address to activate your Afra Tech Point account and receive order updates.
        </Text>
      </Section>

      <Section style={{ marginBottom: "24px" }}>
        <PrimaryButton href={verificationLink} color="#111827" fullWidth>
          Verify Email Address
        </PrimaryButton>
        <Text style={expiryNote}>This link expires in 24 hours.</Text>
      </Section>

      <Section style={fallbackBox}>
        <Text style={fallbackLabel}>If the button doesn&apos;t work, paste this link into your browser:</Text>
        <Text style={fallbackValue}>
          <Link href={verificationLink} style={fallbackLink}>
            {verificationLink}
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
  margin: "0 0 12px",
};

const paragraph: React.CSSProperties = {
  fontSize: "14px",
  color: "#4b5563",
  lineHeight: "22px",
  margin: "0",
};

const expiryNote: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  textAlign: "center" as const,
  margin: "10px 0 0",
};

const fallbackBox: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "8px",
  padding: "14px 16px",
};

const fallbackLabel: React.CSSProperties = {
  fontSize: "11px",
  color: "#71717a",
  margin: "0 0 6px",
};

const fallbackValue: React.CSSProperties = {
  fontSize: "12px",
  margin: "0",
  wordBreak: "break-all" as const,
  lineHeight: "18px",
};

const fallbackLink: React.CSSProperties = {
  color: "#111827",
  textDecoration: "underline",
};
