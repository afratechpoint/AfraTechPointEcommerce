import { Text, Section, Row, Column } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "../components/Layout";
import { PrimaryButton, SecondaryButton } from "../components/Button";
import { getShopUrl } from "../utils";

/* ── Auto-Reply ─────────────────────────────────────────────────────── */
interface ContactAutoReplyProps {
  name: string;
  logoUrl?: string;
  shopUrl?: string;
}

export function ContactAutoReply({
  name,
  logoUrl,
  shopUrl: propShop,
}: ContactAutoReplyProps) {
  const shopUrl = propShop || getShopUrl();

  return (
    <BaseLayout
      previewText="We received your message — Afra Tech Point Support"
      accentColor="#111827"
      accentLabel="Support"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      <Section style={{ marginBottom: "24px" }}>
        <Text style={heading}>We received your message</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{name}</strong>, thank you for contacting Afra Tech Point. Our support team has received your inquiry and typically responds within{" "}
          <strong style={{ color: "#111827", fontWeight: "600" }}>24 hours</strong>.
        </Text>
      </Section>

      <Section style={calloutBox}>
        <Text style={boxLabel}>In the meantime</Text>
        <Text style={calloutText}>
          You can check existing orders in your account dashboard or browse our latest products.
        </Text>
        <Row style={{ marginTop: "14px" }}>
          <Column style={{ paddingRight: "8px" }}>
            <SecondaryButton href={shopUrl}>Browse Store</SecondaryButton>
          </Column>
          <Column>
            <SecondaryButton href={`${shopUrl}/account`}>My Account</SecondaryButton>
          </Column>
        </Row>
      </Section>
    </BaseLayout>
  );
}

/* ── Admin Notification ─────────────────────────────────────────────── */
interface ContactAdminProps {
  name: string;
  email: string;
  message: string;
  subject?: string;
  logoUrl?: string;
  shopUrl?: string;
}

export function ContactAdminNotification({
  name,
  email,
  message,
  subject,
  logoUrl,
  shopUrl,
}: ContactAdminProps) {
  const mailtoSubject = subject
    ? encodeURIComponent(`Re: ${subject}`)
    : encodeURIComponent("Re: Your inquiry");
  const mailtoLink = `mailto:${email}?subject=${mailtoSubject}`;

  return (
    <BaseLayout
      previewText={`New contact inquiry from ${name}`}
      accentColor="#111827"
      accentLabel="Customer Inquiry"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      <Section style={{ marginBottom: "20px" }}>
        <Text style={heading}>New customer message</Text>
        <Text style={paragraph}>
          A visitor submitted an inquiry through the Afra Tech Point contact form.
        </Text>
      </Section>

      {/* Sender Info */}
      <Section style={detailCard}>
        <Text style={boxLabel}>Sender Details</Text>
        <Text style={senderPrimary}>{name}</Text>
        <Text style={senderSecondary}>{email}</Text>
        {subject && <Text style={senderSubject}>Subject: {subject}</Text>}
      </Section>

      {/* Message Body */}
      <Section style={messageCard}>
        <Text style={boxLabel}>Message</Text>
        <Text style={messageText}>{message}</Text>
      </Section>

      {/* CTA */}
      <Section>
        <PrimaryButton href={mailtoLink} color="#111827" fullWidth>
          Reply to {name}
        </PrimaryButton>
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

const calloutBox: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "18px 20px",
};

const boxLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0 0 8px",
};

const calloutText: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  lineHeight: "20px",
  margin: "0",
};

const detailCard: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "16px 20px",
  marginBottom: "14px",
};

const senderPrimary: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "600",
  color: "#111827",
  margin: "0 0 2px",
};

const senderSecondary: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: "0",
};

const senderSubject: React.CSSProperties = {
  fontSize: "13px",
  color: "#111827",
  fontWeight: "500",
  margin: "8px 0 0",
};

const messageCard: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e4e4e7",
  borderLeft: "3px solid #111827",
  borderRadius: "8px",
  padding: "16px 20px",
  marginBottom: "24px",
};

const messageText: React.CSSProperties = {
  fontSize: "14px",
  color: "#1f2937",
  lineHeight: "22px",
  margin: "0",
  whiteSpace: "pre-wrap" as const,
};
