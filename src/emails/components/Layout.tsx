import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
  Hr,
  Row,
  Column,
} from "@react-email/components";
import * as React from "react";
import { getEmailLogoUrl, getShopUrl } from "../utils";

interface LayoutProps {
  children: React.ReactNode;
  previewText?: string;
  accentColor?: string;
  accentLabel?: string;
  badgeEmoji?: string;
  logoUrl?: string;
  shopUrl?: string;
}

export function BaseLayout({
  children,
  previewText,
  accentColor = "#111827",
  accentLabel,
  logoUrl: propLogo,
  shopUrl: propShop,
}: LayoutProps) {
  const shopUrl = propShop || getShopUrl();
  const logoUrl = getEmailLogoUrl(propLogo, shopUrl);
  const shopName = "Afra Tech Point";
  const year = new Date().getFullYear();

  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <meta charSet="utf-8" />
      </Head>
      {previewText && <Preview>{previewText}</Preview>}

      <Body style={body}>
        <Container style={container}>
          <Section style={card}>
            {/* Subtle top hairline brand bar */}
            <Section
              style={{
                height: "3px",
                backgroundColor: accentColor,
                lineHeight: "3px",
                fontSize: "0px",
              }}
            >
              &nbsp;
            </Section>

            {/* Clean White Brand Header */}
            <Section style={cardHeader}>
              <Row>
                <Column style={{ verticalAlign: "middle" }}>
                  <Link href={shopUrl} style={{ textDecoration: "none" }}>
                    <Img
                      src={logoUrl}
                      height="36"
                      alt={shopName}
                      style={{
                        display: "block",
                        height: "36px",
                        width: "auto",
                        maxWidth: "150px",
                        objectFit: "contain",
                      }}
                    />
                  </Link>
                </Column>
                {accentLabel && (
                  <Column align="right" style={{ verticalAlign: "middle" }}>
                    <Text style={headerTag}>{accentLabel}</Text>
                  </Column>
                )}
              </Row>
            </Section>

            <Hr style={divider} />

            {/* Main Content */}
            <Section style={cardBody}>{children}</Section>

            <Hr style={divider} />

            {/* Clean Minimal Footer */}
            <Section style={cardFooter}>
              <Text style={footerLinksRow}>
                <Link href={shopUrl} style={footerLink}>
                  Store
                </Link>
                <span style={footerDot}>&nbsp;&middot;&nbsp;</span>
                <Link href={`${shopUrl}/account`} style={footerLink}>
                  My Account
                </Link>
                <span style={footerDot}>&nbsp;&middot;&nbsp;</span>
                <Link href={`${shopUrl}/contact`} style={footerLink}>
                  Support
                </Link>
              </Text>
              <Text style={footerCopyright}>
                &copy; {year} {shopName} &middot; Dhaka, Bangladesh
              </Text>
              <Text style={footerDisclaimer}>
                This is an automated message from {shopName}. Please do not reply directly unless instructed.
              </Text>
            </Section>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/* ── Styles ──────────────────────────────────────────────────────────── */

const body: React.CSSProperties = {
  backgroundColor: "#f4f4f5",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  margin: "0",
  padding: "32px 12px",
  WebkitFontSmoothing: "antialiased",
};

const container: React.CSSProperties = {
  maxWidth: "560px",
  margin: "0 auto",
};

const card: React.CSSProperties = {
  backgroundColor: "#ffffff",
  borderRadius: "12px",
  border: "1px solid #e4e4e7",
  overflow: "hidden",
};

const cardHeader: React.CSSProperties = {
  padding: "22px 32px",
  backgroundColor: "#ffffff",
};

const headerTag: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.08em",
  margin: "0",
};

const divider: React.CSSProperties = {
  borderColor: "#f0f0f2",
  borderTopWidth: "1px",
  margin: "0",
};

const cardBody: React.CSSProperties = {
  padding: "32px 32px 28px",
};

const cardFooter: React.CSSProperties = {
  padding: "22px 32px 26px",
  backgroundColor: "#fafafa",
  textAlign: "left" as const,
};

const footerLinksRow: React.CSSProperties = {
  fontSize: "12px",
  color: "#52525b",
  margin: "0 0 8px",
  lineHeight: "18px",
};

const footerLink: React.CSSProperties = {
  color: "#18181b",
  textDecoration: "none",
  fontWeight: "600",
};

const footerDot: React.CSSProperties = {
  color: "#d4d4d8",
};

const footerCopyright: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "0 0 6px",
  lineHeight: "18px",
};

const footerDisclaimer: React.CSSProperties = {
  fontSize: "11px",
  color: "#a1a1aa",
  margin: "0",
  lineHeight: "16px",
};
