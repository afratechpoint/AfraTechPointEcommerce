import { Text, Section, Link } from "@react-email/components";
import * as React from "react";
import { getShopUrl } from "../utils";
import { BaseLayout } from "../components/Layout";
import { PrimaryButton } from "../components/Button";

interface PasswordResetEmailProps {
  customerName: string;
  resetLink: string;
  logoUrl?: string;
  shopUrl?: string;
}

export default function PasswordResetEmail({
  customerName,
  resetLink,
  logoUrl,
  shopUrl: propShop,
}: PasswordResetEmailProps) {
  const shopUrl = propShop || getShopUrl();

  return (
    <BaseLayout
      previewText="Reset your Afra Tech Point password"
      accentColor="#111827"
      accentLabel="Security"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      <Section style={{ marginBottom: "24px" }}>
        <Text style={heading}>Reset your password</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>, we received a request to reset the password for your Afra Tech Point account. Click the button below to choose a new password.
        </Text>
      </Section>

      <Section style={{ marginBottom: "24px" }}>
        <PrimaryButton href={resetLink} color="#111827" fullWidth>
          Reset Password
        </PrimaryButton>
        <Text style={expiryNote}>This link expires in 1 hour.</Text>
      </Section>

      <Section style={securityNote}>
        <Text style={securityText}>
          If you did not request a password reset, you can safely ignore this email. Your existing password will remain unchanged.
        </Text>
      </Section>

      <Section style={fallbackBox}>
        <Text style={fallbackLabel}>If the button doesn&apos;t work, paste this link into your browser:</Text>
        <Text style={fallbackValue}>
          <Link href={resetLink} style={fallbackLink}>
            {resetLink}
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

const securityNote: React.CSSProperties = {
  borderTop: "1px solid #f0f0f2",
  paddingTop: "18px",
  marginBottom: "18px",
};

const securityText: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  lineHeight: "20px",
  margin: "0",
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
