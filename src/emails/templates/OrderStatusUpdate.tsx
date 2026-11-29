import { Text, Section, Row, Column } from "@react-email/components";
import * as React from "react";
import { BaseLayout } from "../components/Layout";
import { PrimaryButton } from "../components/Button";
import { getShopUrl } from "../utils";

interface OrderStatusUpdateProps {
  orderId: string;
  customerName?: string;
  status: string;
  trackingInfo?: string;
  logoUrl?: string;
  shopUrl?: string;
}

type StatusConfig = {
  pillBg: string;
  pillBorder: string;
  pillText: string;
  dotColor: string;
  label: string;
  heading: string;
  message: string;
  steps: { label: string; done: (s: string) => boolean }[];
};

const STATUS_CONFIG: Record<string, StatusConfig> = {
  processing: {
    pillBg: "#fffbeb",
    pillBorder: "#fde68a",
    pillText: "#92400e",
    dotColor: "#111827",
    label: "Processing",
    heading: "Your order is being prepared",
    message: "Our team is packing your items and getting everything ready for dispatch.",
    steps: [
      { label: "Order Placed", done: () => true },
      { label: "Processing", done: (s) => ["processing", "shipped", "delivered"].includes(s) },
      { label: "Shipped", done: (s) => ["shipped", "delivered"].includes(s) },
      { label: "Delivered", done: (s) => s === "delivered" },
    ],
  },
  shipped: {
    pillBg: "#eff6ff",
    pillBorder: "#bfdbfe",
    pillText: "#1d4ed8",
    dotColor: "#111827",
    label: "Shipped",
    heading: "Your order is on its way",
    message: "Your package has been handed over to our delivery partner.",
    steps: [
      { label: "Order Placed", done: () => true },
      { label: "Processing", done: () => true },
      { label: "Shipped", done: (s) => ["shipped", "delivered"].includes(s) },
      { label: "Delivered", done: (s) => s === "delivered" },
    ],
  },
  delivered: {
    pillBg: "#ecfdf5",
    pillBorder: "#a7f3d0",
    pillText: "#065f46",
    dotColor: "#065f46",
    label: "Delivered",
    heading: "Your order has been delivered",
    message: "Your order has arrived. Thank you for shopping with Afra Tech Point.",
    steps: [
      { label: "Order Placed", done: () => true },
      { label: "Processing", done: () => true },
      { label: "Shipped", done: () => true },
      { label: "Delivered", done: () => true },
    ],
  },
  cancelled: {
    pillBg: "#fef2f2",
    pillBorder: "#fecaca",
    pillText: "#991b1b",
    dotColor: "#991b1b",
    label: "Cancelled",
    heading: "Your order has been cancelled",
    message:
      "This order has been cancelled. If you have any questions or believe this was a mistake, please contact our support team.",
    steps: [],
  },
  refunded: {
    pillBg: "#f5f3ff",
    pillBorder: "#ddd6fe",
    pillText: "#5b21b6",
    dotColor: "#5b21b6",
    label: "Refunded",
    heading: "Your refund has been processed",
    message:
      "Your refund has been issued. Please allow 3–5 business days for it to reflect in your payment account.",
    steps: [],
  },
};

const DEFAULT_CONFIG: StatusConfig = {
  pillBg: "#f4f4f5",
  pillBorder: "#e4e4e7",
  pillText: "#3f3f46",
  dotColor: "#111827",
  label: "Updated",
  heading: "Order status updated",
  message: "There is a new update on your Afra Tech Point order.",
  steps: [],
};

export default function OrderStatusUpdate({
  orderId,
  customerName,
  status,
  trackingInfo,
  logoUrl,
  shopUrl: propShop,
}: OrderStatusUpdateProps) {
  const shopUrl = propShop || getShopUrl();
  const orderUrl = `${shopUrl}/account?tab=orders`;
  const shortId = orderId.slice(0, 8).toUpperCase();
  const s = String(status || "").toLowerCase();
  const cfg = STATUS_CONFIG[s] || DEFAULT_CONFIG;

  return (
    <BaseLayout
      previewText={`Order #${shortId} is now ${cfg.label} — Afra Tech Point`}
      accentColor="#111827"
      accentLabel={`Order #${shortId}`}
      logoUrl={logoUrl}
      shopUrl={shopUrl}
    >
      {/* Header */}
      <Section style={{ marginBottom: "24px" }}>
        <Text
          style={{
            display: "inline-block",
            fontSize: "11px",
            fontWeight: "600",
            color: cfg.pillText,
            backgroundColor: cfg.pillBg,
            border: `1px solid ${cfg.pillBorder}`,
            borderRadius: "6px",
            padding: "3px 10px",
            margin: "0 0 12px",
          }}
        >
          {cfg.label}
        </Text>
        <Text style={heading}>{cfg.heading}</Text>
        <Text style={paragraph}>
          {customerName ? (
            <>
              Hi <strong style={{ color: "#111827", fontWeight: "600" }}>{customerName}</strong>,{" "}
            </>
          ) : null}
          {cfg.message}
        </Text>
      </Section>

      {/* Tracking Box */}
      {trackingInfo && (
        <Section style={cardBox}>
          <Text style={boxLabel}>Tracking Number</Text>
          <Text style={trackingCode}>{trackingInfo}</Text>
          <Text style={trackingNote}>
            Reference this tracking number with the courier for live delivery updates.
          </Text>
        </Section>
      )}

      {/* Clean Progress Timeline */}
      {cfg.steps.length > 0 && (
        <Section style={cardBox}>
          <Text style={boxLabel}>Order Progress</Text>
          {cfg.steps.map((step, i) => {
            const done = step.done(s);
            return (
              <Row key={step.label} style={{ marginBottom: i < cfg.steps.length - 1 ? "10px" : "0" }}>
                <Column style={{ width: "28px", verticalAlign: "middle" }}>
                  <Text
                    style={{
                      ...stepCircle,
                      backgroundColor: done ? cfg.dotColor : "#f4f4f5",
                      color: done ? "#ffffff" : "#a1a1aa",
                      border: done ? `1px solid ${cfg.dotColor}` : "1px solid #e4e4e7",
                    }}
                  >
                    {done ? "✓" : String(i + 1)}
                  </Text>
                </Column>
                <Column style={{ verticalAlign: "middle" }}>
                  <Text
                    style={{
                      ...stepLabel,
                      color: done ? "#111827" : "#a1a1aa",
                      fontWeight: done ? "600" : "400",
                    }}
                  >
                    {step.label}
                  </Text>
                </Column>
              </Row>
            );
          })}
        </Section>
      )}

      {/* CTA */}
      <Section>
        <PrimaryButton href={orderUrl} color="#111827" fullWidth>
          View Order Details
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

const cardBox: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  border: "1px solid #e4e4e7",
  borderRadius: "10px",
  padding: "18px 20px",
  marginBottom: "20px",
};

const boxLabel: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "600",
  color: "#71717a",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0 0 12px",
};

const trackingCode: React.CSSProperties = {
  fontSize: "18px",
  fontWeight: "700",
  color: "#111827",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  letterSpacing: "0.04em",
  margin: "0 0 6px",
};

const trackingNote: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "0",
  lineHeight: "18px",
};

const stepCircle: React.CSSProperties = {
  width: "20px",
  height: "20px",
  borderRadius: "50%",
  fontSize: "10px",
  fontWeight: "700",
  textAlign: "center" as const,
  lineHeight: "20px",
  margin: "0",
  display: "inline-block",
};

const stepLabel: React.CSSProperties = {
  fontSize: "13px",
  margin: "0",
  lineHeight: "20px",
};
