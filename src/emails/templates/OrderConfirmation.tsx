import { Text, Section, Row, Column } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "../components/Layout";
import { OrderSummary } from "../components/OrderSummary";
import { PrimaryButton } from "../components/Button";
import { getShopUrl } from "../utils";

interface OrderConfirmationProps {
  customerName: string;
  orderId: string;
  items: Array<{ name: string; price: number; quantity: number; variantName?: string }>;
  total: number;
  shippingAddress: any;
  orderDate: string | Date;
  deliveryCharge?: number;
  discount?: number;
  paymentMethod?: string;
  logoUrl?: string;
  shopUrl?: string;
}

export default function OrderConfirmation({
  customerName,
  orderId,
  items,
  total,
  shippingAddress,
  orderDate,
  deliveryCharge,
  discount,
  paymentMethod,
  logoUrl,
  shopUrl: propShop,
}: OrderConfirmationProps) {
  const shopUrl = propShop || getShopUrl();
  const orderUrl = `${shopUrl}/account?tab=orders`;
  const shortId = orderId.slice(0, 8).toUpperCase();

  const formattedDate = new Date(orderDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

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
      previewText={`Order #${shortId} confirmed — Thank you for shopping with Afra Tech Point`}
      accentColor="#111827"
      accentLabel="Order Receipt"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      {/* Header */}
      <Section style={{ marginBottom: "24px" }}>
        <Text style={statusPill}>Order Confirmed</Text>
        <Text style={heading}>Thank you for your order</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>, we have received your order and our team is preparing it. We will notify you with updates along the way.
        </Text>
      </Section>

      {/* Order Meta */}
      <Section style={metaBox}>
        <Row>
          <Column style={{ width: "50%", paddingRight: "12px", borderRight: "1px solid #e4e4e7" }}>
            <Text style={metaLabel}>Order Number</Text>
            <Text style={metaValueMono}>#{shortId}</Text>
          </Column>
          <Column style={{ width: "50%", paddingLeft: "16px" }}>
            <Text style={metaLabel}>Order Date</Text>
            <Text style={metaValue}>{formattedDate}</Text>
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

      {/* Shipping / Delivery Details */}
      {hasPhysicalShipping && (
        <Section style={shippingCard}>
          <Text style={metaLabel}>Shipping Address</Text>
          {shipName && <Text style={shippingName}>{shipName}</Text>}
          {shipAddr && <Text style={shippingLine}>{shipAddr}</Text>}
          {shipCity && <Text style={shippingLine}>{shipCity}</Text>}
          {shipPhone && <Text style={shippingLine}>Phone: {shipPhone}</Text>}
        </Section>
      )}

      {/* CTA */}
      <Section>
        <PrimaryButton href={orderUrl} color="#111827" fullWidth>
          View Order Status
        </PrimaryButton>
        <Text style={helperNote}>
          You can track delivery progress and download receipts anytime from your account.
        </Text>
      </Section>
    </BaseLayout>
  );
}

/* ── Styles ──────────────────────────────────────────────────────────── */

const statusPill: React.CSSProperties = {
  display: "inline-block",
  fontSize: "11px",
  fontWeight: "600",
  color: "#065f46",
  backgroundColor: "#ecfdf5",
  border: "1px solid #a7f3d0",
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
  margin: "0 0 10px",
};

const paragraph: React.CSSProperties = {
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
  marginBottom: "20px",
};

const metaLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0 0 6px",
};

const metaValue: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "600",
  color: "#111827",
  margin: "0",
};

const metaValueMono: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#111827",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  margin: "0",
};

const shippingCard: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "16px 20px",
  marginBottom: "24px",
};

const shippingName: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "600",
  color: "#111827",
  margin: "0 0 2px",
  lineHeight: "20px",
};

const shippingLine: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: "0",
  lineHeight: "20px",
};

const helperNote: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  textAlign: "center" as const,
  margin: "12px 0 0",
  lineHeight: "18px",
};
