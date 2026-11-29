import { Text, Section } from "@react-email/components";
import * as React from "react";
import { getShopUrl } from "../utils";
import { BaseLayout } from "../components/Layout";

interface OtpEmailProps {
  customerName?: string;
  otp: string;
  actionType: "login" | "register" | "google_setup";
  logoUrl?: string;
  shopUrl?: string;
}

export default function OtpEmail({
  customerName = "Customer",
  otp,
  actionType,
  logoUrl,
  shopUrl: propShop,
}: OtpEmailProps) {
  const shopUrl = propShop || getShopUrl();

  const headingText =
    actionType === "google_setup"
      ? "Verify your email address"
      : actionType === "register"
      ? "Confirm your account"
      : "Your sign-in verification code";

  const bodyText =
    actionType === "google_setup"
      ? "Enter the verification code below to confirm your Gmail and set your Afra Tech Point account password."
      : actionType === "register"
      ? "Enter the verification code below to finish creating your Afra Tech Point account."
      : "Enter the verification code below to complete your sign-in to Afra Tech Point.";

  const headerTag =
    actionType === "google_setup"
      ? "Account Setup"
      : actionType === "register"
      ? "Registration"
      : "Verification";

  const cleanOtp = String(otp || "").trim();

  return (
    <BaseLayout
      previewText={`Your Afra Tech Point verification code is ${cleanOtp}`}
      accentColor="#111827"
      accentLabel={headerTag}
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      <Section style={{ marginBottom: "24px" }}>
        <Text style={heading}>{headingText}</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>,
        </Text>
        <Text style={{ ...paragraph, marginBottom: "0" }}>{bodyText}</Text>
      </Section>

      {/* Clean Monospace Verification Code Card — no spaces inside digits for 1-tap copy */}
      <Section style={codeCard}>
        <Text style={codeLabel}>Verification code</Text>
        <Text style={codeDigits}>{cleanOtp}</Text>
        <Text style={codeExpiry}>This code expires in 10 minutes.</Text>
      </Section>

      {/* Subtle Security Footnote */}
      <Section style={securityNote}>
        <Text style={securityText}>
          If you did not request this code, you can safely ignore this email. Never share this code with anyone, including Afra Tech Point staff.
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
  margin: "0 0 14px",
};

const paragraph: React.CSSProperties = {
  fontSize: "14px",
  color: "#4b5563",
  lineHeight: "22px",
  margin: "0 0 10px",
};

const codeCard: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "24px 20px",
  textAlign: "center" as const,
  marginBottom: "24px",
};

const codeLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  textTransform: "uppercase" as const,
  letterSpacing: "0.08em",
  color: "#71717a",
  margin: "0 0 10px",
};

const codeDigits: React.CSSProperties = {
  fontSize: "34px",
  fontWeight: "700",
  letterSpacing: "8px",
  color: "#111827",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  margin: "0",
  lineHeight: "42px",
};

const codeExpiry: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "10px 0 0",
};

const securityNote: React.CSSProperties = {
  borderTop: "1px solid #f0f0f2",
  paddingTop: "18px",
};

const securityText: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  lineHeight: "19px",
  margin: "0",
};
