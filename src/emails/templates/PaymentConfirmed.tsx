import { Text, Section, Row, Column } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "../components/Layout";
import { PrimaryButton } from "../components/Button";
import { getShopUrl } from "../utils";
import { OrderSummary } from "../components/OrderSummary";

interface PaymentConfirmedProps {
  orderId: string;
  customerName: string;
  amount?: number;
  currency?: string;
  items?: any[];
  total?: number;
  deliveryCharge?: number;
  discount?: number;
  paymentMethod?: string;
  logoUrl?: string;
  shopUrl?: string;
}

export default function PaymentConfirmed({
  orderId,
  customerName,
  amount,
  currency = "৳",
  items,
  total,
  deliveryCharge,
  discount,
  paymentMethod,
  logoUrl,
  shopUrl: propShop,
}: PaymentConfirmedProps) {
  const shopUrl = propShop || getShopUrl();
  const orderUrl = `${shopUrl}/account?tab=orders`;
  const shortId = orderId.slice(0, 8).toUpperCase();
  const displayAmount = amount !== undefined ? amount : total;

  return (
    <BaseLayout
      previewText={`Payment verified for order #${shortId} — Afra Tech Point`}
      accentColor="#111827"
      accentLabel="Payment Receipt"
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      {/* Header */}
      <Section style={{ marginBottom: "24px" }}>
        <Text style={statusPill}>Payment Verified</Text>
        <Text style={heading}>We received your payment</Text>
        <Text style={paragraph}>
          Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>, your payment has been verified. Your order is now being processed.
        </Text>
      </Section>

      {/* Clean Payment Strip */}
      {displayAmount !== undefined && (
        <Section style={receiptBox}>
          <Row>
            <Column style={{ width: "50%", paddingRight: "12px", borderRight: "1px solid #e4e4e7" }}>
              <Text style={metaLabel}>Amount Paid</Text>
              <Text style={amountValue}>
                {currency}
                {Number(displayAmount).toFixed(2)}
              </Text>
            </Column>
            <Column style={{ width: "50%", paddingLeft: "16px" }}>
              <Text style={metaLabel}>Order Reference</Text>
              <Text style={refValue}>#{shortId}</Text>
              {paymentMethod && <Text style={methodSub}>via {paymentMethod}</Text>}
            </Column>
          </Row>
        </Section>
      )}

      {/* Order Summary */}
      {items && items.length > 0 && (
        <OrderSummary
          items={items}
          total={total || amount || 0}
          deliveryCharge={deliveryCharge}
          discount={discount}
          paymentMethod={paymentMethod}
        />
      )}

      {/* CTA */}
      <Section>
        <PrimaryButton href={orderUrl} color="#111827" fullWidth>
          View Order Status
        </PrimaryButton>
        <Text style={helperNote}>
          You will receive an email update as soon as your order status changes.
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

const receiptBox: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "18px 20px",
  marginBottom: "24px",
};

const metaLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0 0 4px",
};

const amountValue: React.CSSProperties = {
  fontSize: "22px",
  fontWeight: "700",
  color: "#065f46",
  margin: "0",
};

const refValue: React.CSSProperties = {
  fontSize: "15px",
  fontWeight: "700",
  color: "#111827",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  margin: "0",
};

const methodSub: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "2px 0 0",
};

const helperNote: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  textAlign: "center" as const,
  margin: "12px 0 0",
  lineHeight: "18px",
};
