import { Text, Section, Row, Column } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "../components/Layout";
import { OrderSummary } from "../components/OrderSummary";
import { PrimaryButton } from "../components/Button";
import { getShopUrl } from "../utils";

interface NewOrderAdminProps {
  orderId: string;
  customerName: string;
  customerEmail?: string;
  total: number;
  items: Array<{ name: string; price: number; quantity: number; variantName?: string }>;
  shippingAddress?: any;
  deliveryCharge?: number;
  discount?: number;
  paymentMethod?: string;
  logoUrl?: string;
  shopUrl?: string;
}

export default function NewOrderAdminNotification({
  orderId,
  customerName,
  customerEmail,
  total,
  items,
  shippingAddress,
  deliveryCharge,
  discount,
  paymentMethod,
  logoUrl,
  shopUrl,
}: NewOrderAdminProps) {
  const finalShopUrl = shopUrl || getShopUrl();
  const adminUrl = `${finalShopUrl}/admin/orders/${orderId}`;
  const shortId = orderId.slice(0, 8).toUpperCase();

  const shipName = String(shippingAddress?.fullName || "").trim();
  const shipAddr = String(shippingAddress?.address || "").trim();
  const shipCity = [shippingAddress?.city, shippingAddress?.postalCode]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(", ");
  const shipPhone = String(shippingAddress?.phone || "").trim();
  const hasPhysicalShipping = Boolean(shipAddr || shipCity || shipPhone);

  return (
    <BaseLayout
      previewText={`New order #${shortId} — ৳${Number(total || 0).toFixed(2)} from ${customerName}`}
      accentColor="#111827"
      accentLabel="New Order"
      logoUrl={logoUrl}
      shopUrl={finalShopUrl}
    >
      {/* Header */}
      <Section style={{ marginBottom: "24px" }}>
        <Text style={statusPill}>Action Required</Text>
        <Text style={heading}>New order received</Text>
        <Text style={subheading}>
          A new order has been placed on Afra Tech Point. Review the details below to begin fulfillment.
        </Text>
      </Section>

      {/* Clean Key Metrics Strip */}
      <Section style={metaBox}>
        <Row>
          <Column style={{ width: "50%", paddingRight: "12px", borderRight: "1px solid #e4e4e7" }}>
            <Text style={metaLabel}>Order ID</Text>
            <Text style={metaValueMono}>#{shortId}</Text>
          </Column>
          <Column style={{ width: "50%", paddingLeft: "16px" }}>
            <Text style={metaLabel}>Order Total</Text>
            <Text style={metaValue}>৳{Number(total || 0).toFixed(2)}</Text>
          </Column>
        </Row>
      </Section>

      {/* Customer & Delivery Grid */}
      <Section style={infoCard}>
        <Row>
          <Column style={{ width: "50%", verticalAlign: "top", paddingRight: "12px" }}>
            <Text style={sectionLabel}>Customer</Text>
            <Text style={infoPrimary}>{customerName || "Customer"}</Text>
            {customerEmail && <Text style={infoSecondary}>{customerEmail}</Text>}
          </Column>
          <Column style={{ width: "50%", verticalAlign: "top", paddingLeft: "12px" }}>
            <Text style={sectionLabel}>Delivery</Text>
            {hasPhysicalShipping ? (
              <>
                {shipName && <Text style={infoPrimary}>{shipName}</Text>}
                {shipAddr && <Text style={infoSecondary}>{shipAddr}</Text>}
                {shipCity && <Text style={infoSecondary}>{shipCity}</Text>}
                {shipPhone && <Text style={infoSecondary}>Phone: {shipPhone}</Text>}
              </>
            ) : (
              <Text style={infoSecondary}>Digital / Virtual fulfillment</Text>
            )}
          </Column>
        </Row>
      </Section>

      {/* Order Summary */}
      <OrderSummary
        items={items}
        total={total}
        deliveryCharge={deliveryCharge}
        discount={discount}
        paymentMethod={paymentMethod}
      />

      {/* CTA */}
      <Section>
        <PrimaryButton href={adminUrl} color="#111827" fullWidth>
          View Order in Admin Panel
        </PrimaryButton>
      </Section>
    </BaseLayout>
  );
}

/* ── Styles ──────────────────────────────────────────────────────────── */

const statusPill: React.CSSProperties = {
  display: "inline-block",
  fontSize: "11px",
  fontWeight: "600",
  color: "#991b1b",
  backgroundColor: "#fef2f2",
  border: "1px solid #fecaca",
  borderRadius: "6px",
  padding: "3px 10px",
  margin: "0 0 12px",
};

const heading: React.CSSProperties = {
  fontSize: "22px",
  fontWeight: "700",
  color: "#111827",
  letterSpacing: "-0.02em",
  lineHeight: "30px",
  margin: "0 0 8px",
};

const subheading: React.CSSProperties = {
  fontSize: "14px",
  color: "#4b5563",
  lineHeight: "22px",
  margin: "0",
};

const metaBox: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "16px 20px",
  marginBottom: "16px",
};

const metaLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0 0 4px",
};

const metaValue: React.CSSProperties = {
  fontSize: "18px",
  fontWeight: "700",
  color: "#111827",
  margin: "0",
};

const metaValueMono: React.CSSProperties = {
  fontSize: "16px",
  fontWeight: "700",
  color: "#111827",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  margin: "0",
};

const infoCard: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "16px 20px",
  marginBottom: "20px",
};

const sectionLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0 0 8px",
};

const infoPrimary: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "600",
  color: "#111827",
  margin: "0 0 2px",
  lineHeight: "20px",
};

const infoSecondary: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: "0",
  lineHeight: "20px",
};
