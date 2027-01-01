import * as React from "react";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { OrderSnapshotDraft } from "@/lib/orders/foundation";

export type AdminOrderAlertEmailProps = {
  orderReference: string;
  snapshot: OrderSnapshotDraft;
  appUrl?: string;
};

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

function formatPaymentMethod(
  method: OrderSnapshotDraft["order"]["paymentMethod"],
): string {
  return (method as string) === "cash_on_delivery"
    ? "Cash on Delivery (COD)"
    : "Card / Wallet (Stripe)";
}

function formatPaymentState(
  state: OrderSnapshotDraft["order"]["paymentState"],
): string {
  return (state as string) === "pending_collection"
    ? "Pending Collection"
    : "Paid";
}

export function AdminOrderAlertEmail({
  orderReference,
  snapshot,
  appUrl = "https://baileysfurniture.co.uk",
}: AdminOrderAlertEmailProps) {
  const { order, items } = snapshot;
  const adminOrdersUrl = `${appUrl}/admin/orders/`;
  const paymentMethodLabel = formatPaymentMethod(order.paymentMethod);
  const paymentStateLabel = formatPaymentState(order.paymentState);

  return (
    <Html>
      <Head />
      <Preview>
        New Order {orderReference} — {formatPence(order.orderPaymentTotalPence)} (
        {order.deliveryPostcode})
      </Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerSection}>
            <Text style={eyebrow}>STORE OWNER ALERT</Text>
            <Heading style={brandTitle}>New Order Received</Heading>
            <Text style={brandSubtitle}>Baileys Furniture Storefront</Text>
          </Section>

          <Hr style={divider} />

          <Section style={summaryHighlight}>
            <Text style={refLabel}>Order Reference</Text>
            <Text style={refValue}>{orderReference}</Text>
            <Text style={totalValue}>
              {formatPence(order.orderPaymentTotalPence)}
            </Text>
            <Text style={paymentBadge}>
              {paymentMethodLabel} • {paymentStateLabel}
            </Text>
          </Section>

          <Section style={detailsSection}>
            <Heading as="h3" style={sectionHeading}>
              Customer &amp; Delivery Summary
            </Heading>
            <Text style={detailLine}>
              <strong>Customer:</strong> {order.customerFullName} (
              {order.customerMobile})
            </Text>
            <Text style={detailLine}>
              <strong>Email:</strong> {order.customerEmail}
            </Text>
            <Text style={detailLine}>
              <strong>Postcode:</strong> {order.deliveryPostcode} —{" "}
              {order.deliveryAddressLine1}, {order.deliveryTownCity}
            </Text>
            <Text style={detailLine}>
              <strong>Payment Method &amp; State:</strong> {paymentMethodLabel}{" "}
              ({paymentStateLabel})
            </Text>
            {order.assemblyTotalPence > 0 ? (
              <Text style={detailLine}>
                <strong>Assembly (Pay Technician):</strong>{" "}
                {formatPence(order.assemblyTotalPence)}
              </Text>
            ) : null}
          </Section>

          <Section style={detailsSection}>
            <Heading as="h3" style={sectionHeading}>
              Item Summary ({items.length})
            </Heading>
            {items.map((item, index) => (
              <div key={`${item.productCode}-${index}`} style={itemRow}>
                <Text style={itemTitle}>
                  {item.quantity}x {item.productName}{" "}
                  <span style={itemCode}>({item.productCode})</span> —{" "}
                  <strong>{formatPence(item.lineTotalPence)}</strong>
                </Text>
                {item.configurations && item.configurations.length > 0 ? (
                  <Text style={itemMeta}>
                    {item.configurations
                      .map(
                        (cfg) =>
                          `${cfg.optionGroupLabel}: ${cfg.optionValueLabel}`,
                      )
                      .join(" • ")}
                  </Text>
                ) : null}
              </div>
            ))}
          </Section>

          <Section style={ctaSection}>
            <Button style={ctaButton} href={adminOrdersUrl}>
              Open Admin Orders Dashboard
            </Button>
            <Text style={ctaSubtext}>
              Direct link:{" "}
              <Link href={adminOrdersUrl} style={inlineLink}>
                {adminOrdersUrl}
              </Link>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

const main: React.CSSProperties = {
  backgroundColor: "#f4f4f5",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  margin: 0,
  padding: "28px 0",
};

const container: React.CSSProperties = {
  backgroundColor: "#ffffff",
  borderRadius: "8px",
  border: "1px solid #e4e4e7",
  maxWidth: "580px",
  margin: "0 auto",
  padding: "28px 24px",
};

const headerSection: React.CSSProperties = {
  textAlign: "center",
  paddingBottom: "8px",
};

const eyebrow: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: "700",
  letterSpacing: "0.14em",
  color: "#8C5E35",
  margin: "0 0 6px 0",
};

const brandTitle: React.CSSProperties = {
  fontSize: "20px",
  fontWeight: "700",
  color: "#1A1816",
  margin: "0 0 4px 0",
};

const brandSubtitle: React.CSSProperties = {
  fontSize: "13px",
  color: "#71717a",
  margin: 0,
};

const divider: React.CSSProperties = {
  borderColor: "#e4e4e7",
  margin: "16px 0",
};

const summaryHighlight: React.CSSProperties = {
  backgroundColor: "#FAF7F2",
  border: "1px solid #e7dfd2",
  borderRadius: "8px",
  padding: "16px",
  textAlign: "center",
  marginBottom: "20px",
};

const refLabel: React.CSSProperties = {
  fontSize: "11px",
  textTransform: "uppercase",
  letterSpacing: "0.06em",
  color: "#71717a",
  margin: "0 0 2px 0",
};

const refValue: React.CSSProperties = {
  fontSize: "17px",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontWeight: "700",
  color: "#1A1816",
  margin: "0 0 8px 0",
};

const totalValue: React.CSSProperties = {
  fontSize: "24px",
  fontWeight: "700",
  color: "#192721",
  margin: "0 0 4px 0",
};

const paymentBadge: React.CSSProperties = {
  fontSize: "12px",
  fontWeight: "600",
  color: "#8C5E35",
  margin: 0,
};

const detailsSection: React.CSSProperties = {
  marginBottom: "18px",
  borderBottom: "1px solid #f4f4f5",
  paddingBottom: "14px",
};

const sectionHeading: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#1A1816",
  margin: "0 0 10px 0",
};

const detailLine: React.CSSProperties = {
  fontSize: "13px",
  lineHeight: "1.5",
  color: "#3f3f46",
  margin: "0 0 5px 0",
};

const itemRow: React.CSSProperties = {
  marginBottom: "8px",
};

const itemTitle: React.CSSProperties = {
  fontSize: "13px",
  lineHeight: "1.45",
  color: "#18181b",
  margin: 0,
};

const itemCode: React.CSSProperties = {
  color: "#71717a",
  fontSize: "12px",
};

const itemMeta: React.CSSProperties = {
  fontSize: "12px",
  color: "#52525b",
  margin: "2px 0 0 0",
};

const ctaSection: React.CSSProperties = {
  textAlign: "center",
  paddingTop: "8px",
};

const ctaButton: React.CSSProperties = {
  backgroundColor: "#1A1816",
  borderRadius: "6px",
  color: "#FAF7F2",
  fontSize: "14px",
  fontWeight: "600",
  textDecoration: "none",
  textAlign: "center",
  display: "inline-block",
  padding: "12px 24px",
};

const ctaSubtext: React.CSSProperties = {
  fontSize: "12px",
  color: "#71717a",
  margin: "12px 0 0 0",
};

const inlineLink: React.CSSProperties = {
  color: "#8C5E35",
  textDecoration: "underline",
};
