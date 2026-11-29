import { Column, Row, Section, Text, Hr } from "@react-email/components";
import * as React from "react";

interface OrderItem {
  name: string;
  price: number;
  quantity: number;
  variantName?: string;
}

interface OrderSummaryProps {
  items: OrderItem[];
  total: number;
  currency?: string;
  deliveryCharge?: number;
  discount?: number;
  paymentMethod?: string;
}

export function OrderSummary({
  items,
  total,
  currency = "৳",
  deliveryCharge = 0,
  discount = 0,
  paymentMethod,
}: OrderSummaryProps) {
  const safeItems = items || [];
  const subtotal = safeItems.reduce(
    (acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 1),
    0
  );

  return (
    <Section style={wrapper}>
      {/* Table Header */}
      <Section style={tableHeader}>
        <Row>
          <Column>
            <Text style={tableHeaderText}>
              Order Summary ({safeItems.length} item{safeItems.length !== 1 ? "s" : ""})
            </Text>
          </Column>
          <Column align="right">
            <Text style={tableHeaderText}>Amount</Text>
          </Column>
        </Row>
      </Section>

      {/* Item Rows */}
      <Section style={{ padding: "0 20px" }}>
        {safeItems.map((item, index) => (
          <React.Fragment key={index}>
            <Row style={{ padding: "14px 0" }}>
              <Column style={{ verticalAlign: "top", paddingRight: "12px" }}>
                <Text style={itemName}>{item.name}</Text>
                {item.variantName && <Text style={itemMeta}>{item.variantName}</Text>}
                <Text style={itemMeta}>
                  Qty {item.quantity} &times; {currency}
                  {Number(item.price || 0).toFixed(2)}
                </Text>
              </Column>
              <Column align="right" style={{ verticalAlign: "top", whiteSpace: "nowrap" as const }}>
                <Text style={itemTotal}>
                  {currency}
                  {(Number(item.price || 0) * Number(item.quantity || 1)).toFixed(2)}
                </Text>
              </Column>
            </Row>
            {index < safeItems.length - 1 && <Hr style={rowDivider} />}
          </React.Fragment>
        ))}
      </Section>

      {/* Totals Breakdown */}
      <Section style={totalsSection}>
        <Row style={{ marginBottom: "6px" }}>
          <Column>
            <Text style={totalLabel}>Subtotal</Text>
          </Column>
          <Column align="right">
            <Text style={totalValue}>
              {currency}
              {subtotal.toFixed(2)}
            </Text>
          </Column>
        </Row>

        {discount > 0 && (
          <Row style={{ marginBottom: "6px" }}>
            <Column>
              <Text style={{ ...totalLabel, color: "#047857" }}>Discount</Text>
            </Column>
            <Column align="right">
              <Text style={{ ...totalValue, color: "#047857" }}>
                -{currency}
                {Number(discount).toFixed(2)}
              </Text>
            </Column>
          </Row>
        )}

        <Row style={{ marginBottom: "12px" }}>
          <Column>
            <Text style={totalLabel}>Delivery</Text>
          </Column>
          <Column align="right">
            <Text style={totalValue}>
              {deliveryCharge > 0 ? `${currency}${Number(deliveryCharge).toFixed(2)}` : "Free"}
            </Text>
          </Column>
        </Row>

        <Hr style={totalsDivider} />

        <Row style={{ paddingTop: "12px" }}>
          <Column style={{ verticalAlign: "middle" }}>
            <Text style={grandTotalLabel}>Total</Text>
            {paymentMethod && <Text style={paymentMethodText}>Paid via {paymentMethod}</Text>}
          </Column>
          <Column align="right" style={{ verticalAlign: "middle" }}>
            <Text style={grandTotalValue}>
              {currency}
              {Number(total || 0).toFixed(2)}
            </Text>
          </Column>
        </Row>
      </Section>
    </Section>
  );
}

/* ── Styles ─────────────────────────────────────────────────────────── */

const wrapper: React.CSSProperties = {
  backgroundColor: "#ffffff",
  borderRadius: "10px",
  border: "1px solid #e4e4e7",
  overflow: "hidden",
  marginBottom: "24px",
};

const tableHeader: React.CSSProperties = {
  padding: "11px 20px",
  backgroundColor: "#f9fafb",
  borderBottom: "1px solid #e4e4e7",
};

const tableHeaderText: React.CSSProperties = {
  color: "#71717a",
  fontSize: "11px",
  fontWeight: "600",
  textTransform: "uppercase" as const,
  letterSpacing: "0.06em",
  margin: "0",
};

const rowDivider: React.CSSProperties = {
  borderColor: "#f4f4f5",
  margin: "0",
};

const itemName: React.CSSProperties = {
  fontSize: "14px",
  color: "#111827",
  margin: "0 0 2px",
  fontWeight: "600",
  lineHeight: "20px",
};

const itemMeta: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "0",
  lineHeight: "18px",
};

const itemTotal: React.CSSProperties = {
  fontSize: "14px",
  color: "#111827",
  margin: "0",
  fontWeight: "600",
  lineHeight: "20px",
};

const totalsSection: React.CSSProperties = {
  backgroundColor: "#f9fafb",
  borderTop: "1px solid #e4e4e7",
  padding: "16px 20px",
};

const totalLabel: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: "0",
  lineHeight: "20px",
};

const totalValue: React.CSSProperties = {
  fontSize: "13px",
  color: "#18181b",
  margin: "0",
  fontWeight: "500",
  lineHeight: "20px",
};

const totalsDivider: React.CSSProperties = {
  borderColor: "#e4e4e7",
  margin: "0",
};

const grandTotalLabel: React.CSSProperties = {
  fontSize: "14px",
  color: "#111827",
  margin: "0",
  fontWeight: "700",
  lineHeight: "20px",
};

const paymentMethodText: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "2px 0 0",
  lineHeight: "16px",
};

const grandTotalValue: React.CSSProperties = {
  fontSize: "18px",
  color: "#111827",
  margin: "0",
  fontWeight: "700",
  lineHeight: "24px",
};
