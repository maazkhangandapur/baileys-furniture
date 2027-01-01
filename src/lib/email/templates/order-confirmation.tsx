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

export type OrderConfirmationEmailProps = {
  orderReference: string;
  snapshot: OrderSnapshotDraft;
  appUrl?: string;
};

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

export function OrderConfirmationEmail({
  orderReference,
  snapshot,
  appUrl = "https://baileysfurniture.co.uk",
}: OrderConfirmationEmailProps) {
  const { order, items } = snapshot;
  const isCardOrder =
    (order.paymentMethod as string) !== "cash_on_delivery" ||
    order.paymentState === "paid";
  const trackingUrl = `${appUrl}/track-order/?ref=${encodeURIComponent(
    orderReference,
  )}&postcode=${encodeURIComponent(order.deliveryPostcode)}`;

  const floorDescription =
    order.deliveryFloorNumber === 0
      ? "Ground Floor"
      : `Floor ${order.deliveryFloorNumber} (${
          order.deliveryHasSuitableWorkingLift ? "Lift Available" : "Stairs Only"
        })`;

  return (
    <Html>
      <Head />
      <Preview>
        Order Confirmed: {orderReference} - Baileys Furniture
      </Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Header Brand */}
          <Section style={headerSection}>
            <Heading style={brandTitle}>BAILEYS FURNITURE</Heading>
            <Text style={brandSubtitle}>
              Handcrafted Luxury Beds & Furniture
            </Text>
          </Section>

          <Hr style={divider} />

          {/* Confirmation Banner */}
          <Section style={contentSection}>
            <Heading as="h2" style={greetingHeading}>
              Thank you for your order, {order.customerFullName}!
            </Heading>
            <Text style={paragraph}>
              We have received your order and our workshop is preparing your items.
              Below is a complete summary of your order and delivery details.
            </Text>

            <Section style={referenceBox}>
              <Text style={referenceLabel}>Order Reference</Text>
              <Text style={referenceNumber}>{orderReference}</Text>
            </Section>
          </Section>

          {/* Delivery & Payment Information */}
          <Section style={cardSection}>
            <Heading as="h3" style={sectionHeading}>
              Delivery & Payment Details
            </Heading>
            <div style={gridRow}>
              <div style={gridCol}>
                <Text style={detailLabel}>Delivery Address</Text>
                <Text style={detailValue}>
                  {order.deliveryAddressLine1}
                  {order.deliveryAddressLine2 ? (
                    <>
                      <br />
                      {order.deliveryAddressLine2}
                    </>
                  ) : null}
                  <br />
                  {order.deliveryTownCity}
                  <br />
                  <strong>{order.deliveryPostcode}</strong>
                </Text>
                <Text style={detailMeta}>
                  <strong>Access:</strong> {floorDescription}
                </Text>
                {order.deliveryInstructions ? (
                  <Text style={detailMeta}>
                    <strong>Instructions:</strong> {order.deliveryInstructions}
                  </Text>
                ) : null}
              </div>
              <div style={gridCol}>
                <Text style={detailLabel}>Contact Information</Text>
                <Text style={detailValue}>
                  {order.customerFullName}
                  <br />
                  {order.customerEmail}
                  <br />
                  {order.customerMobile}
                </Text>

                <div style={{ marginTop: "12px" }}>
                  <Text style={detailLabel}>Payment Method</Text>
                  <Text style={highlightPayment}>
                    {isCardOrder
                      ? "Paid by Card / Digital Wallet"
                      : "Cash on Delivery (COD)"}
                  </Text>
                  <Text style={detailMeta}>
                    {isCardOrder
                      ? "Payment confirmed online via Stripe."
                      : "Pay the driver directly in cash upon delivery."}
                  </Text>
                </div>
              </div>
            </div>
          </Section>

          {/* Items Summary */}
          <Section style={cardSection}>
            <Heading as="h3" style={sectionHeading}>
              Order Items ({items.length})
            </Heading>
            {items.map((item, index) => (
              <div key={`${item.productCode}-${index}`} style={itemRow}>
                <div style={{ flex: "1 1 70%" }}>
                  <Text style={itemTitle}>
                    {item.quantity}x {item.productName}
                  </Text>
                  <Text style={itemCode}>Code: {item.productCode}</Text>

                  {/* Options */}
                  {item.configurations && item.configurations.length > 0 ? (
                    <div style={optionsContainer}>
                      {item.configurations.map((cfg, cfgIdx) => (
                        <span key={cfgIdx} style={optionTag}>
                          {cfg.optionGroupLabel}: {cfg.optionValueLabel}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {/* Adjustments */}
                  {item.adjustments && item.adjustments.length > 0 ? (
                    <div style={adjustmentsContainer}>
                      {item.adjustments.map((adj, adjIdx) => (
                        <Text key={adjIdx} style={adjustmentText}>
                          + {adj.label} ({formatPence(adj.totalAmountPence)})
                        </Text>
                      ))}
                    </div>
                  ) : null}

                  {/* Assembly */}
                  {item.assembly ? (
                    <Text style={assemblyText}>
                      🔧 Assembly Service: {item.assembly.label} (
                      {formatPence(item.assembly.totalChargePence)})
                      <span style={{ display: "block", fontSize: "11px", color: "#64748b" }}>
                        Pay technician directly after completion
                      </span>
                    </Text>
                  ) : null}
                </div>
                <div style={{ textAlign: "right", flex: "1 1 30%" }}>
                  <Text style={itemPrice}>{formatPence(item.lineTotalPence)}</Text>
                </div>
              </div>
            ))}
          </Section>

          {/* Totals Breakdown */}
          <Section style={cardSection}>
            <Heading as="h3" style={sectionHeading}>
              Payment Summary
            </Heading>
            <div style={summaryRow}>
              <Text style={summaryLabel}>Merchandise Subtotal</Text>
              <Text style={summaryValue}>
                {formatPence(order.merchandiseSubtotalPence)}
              </Text>
            </div>
            <div style={summaryRow}>
              <Text style={summaryLabel}>Delivery</Text>
              <Text style={summaryValueFree}>FREE</Text>
            </div>
            <div style={summaryRow}>
              <Text style={summaryLabel}>Floor Handling</Text>
              <Text style={summaryValue}>
                {order.floorHandlingChargePence > 0
                  ? formatPence(order.floorHandlingChargePence)
                  : "FREE"}
              </Text>
            </div>

            <Hr style={subDivider} />

            <div style={totalHighlightBox}>
              <div>
                <Text style={totalMainLabel}>
                  {isCardOrder ? "Total Paid" : "Total to Pay Driver (Cash)"}
                </Text>
                <Text style={totalSubLabel}>
                  {isCardOrder
                    ? "Payment received online via Stripe"
                    : "Due upon delivery at your door"}
                </Text>
              </div>
              <Text style={totalMainValue}>
                {formatPence(order.orderPaymentTotalPence)}
              </Text>
            </div>

            {order.assemblyTotalPence > 0 ? (
              <div style={assemblyTotalBox}>
                <Text style={assemblyTotalLabel}>
                  Technician Assembly (Separate Cash Payment)
                </Text>
                <Text style={assemblyTotalValue}>
                  {formatPence(order.assemblyTotalPence)}
                </Text>
              </div>
            ) : null}
          </Section>

          {/* Call to Action Button */}
          <Section style={ctaSection}>
            <Button style={ctaButton} href={trackingUrl}>
              Track Your Order Status
            </Button>
            <Text style={ctaSubtext}>
              Or visit{" "}
              <Link href={trackingUrl} style={inlineLink}>
                {trackingUrl}
              </Link>
            </Text>
          </Section>

          <Hr style={divider} />

          {/* Footer */}
          <Section style={footerSection}>
            <Text style={footerHeading}>What Happens Next?</Text>
            <Text style={footerParagraph}>
              1. Our dispatch team will schedule your delivery route.
              <br />
              2. Our driver will call or text you beforehand to confirm your delivery time slot.
              {isCardOrder ? (
                <>
                  <br />
                  3. Your order is paid in full—simply ensure someone is available to receive delivery.
                </>
              ) : (
                <>
                  <br />
                  3. Please ensure the exact cash payment is available upon delivery.
                </>
              )}
            </Text>
            <Text style={footerNote}>
              Questions about your delivery? Reply directly to this email or reach us at{" "}
              <Link href="mailto:orders@baileysfurniture.co.uk" style={inlineLink}>
                orders@baileysfurniture.co.uk
              </Link>
              .
            </Text>
            <Text style={copyright}>
              © 2026 Baileys Furniture UK. All rights reserved.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

/* ==========================================================================
   Styles
   ========================================================================== */

const main: React.CSSProperties = {
  backgroundColor: "#f4f4f5",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  margin: 0,
  padding: "32px 0",
};

const container: React.CSSProperties = {
  backgroundColor: "#ffffff",
  borderRadius: "8px",
  border: "1px solid #e4e4e7",
  maxWidth: "600px",
  margin: "0 auto",
  padding: "32px 24px",
  boxShadow: "0 1px 3px rgba(0, 0, 0, 0.05)",
};

const headerSection: React.CSSProperties = {
  textAlign: "center",
  paddingBottom: "12px",
};

const brandTitle: React.CSSProperties = {
  fontSize: "22px",
  fontWeight: "800",
  letterSpacing: "0.08em",
  color: "#18181b",
  margin: "0 0 4px 0",
};

const brandSubtitle: React.CSSProperties = {
  fontSize: "13px",
  color: "#71717a",
  margin: 0,
};

const divider: React.CSSProperties = {
  borderColor: "#e4e4e7",
  margin: "20px 0",
};

const subDivider: React.CSSProperties = {
  borderColor: "#f4f4f5",
  margin: "12px 0",
};

const contentSection: React.CSSProperties = {
  marginBottom: "20px",
};

const greetingHeading: React.CSSProperties = {
  fontSize: "18px",
  fontWeight: "700",
  color: "#18181b",
  margin: "0 0 8px 0",
};

const paragraph: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: "1.5",
  color: "#3f3f46",
  margin: "0 0 16px 0",
};

const referenceBox: React.CSSProperties = {
  backgroundColor: "#f4f4f5",
  borderRadius: "6px",
  padding: "12px 16px",
  textAlign: "center",
  border: "1px solid #e4e4e7",
};

const referenceLabel: React.CSSProperties = {
  fontSize: "11px",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  color: "#71717a",
  fontWeight: "600",
  margin: 0,
};

const referenceNumber: React.CSSProperties = {
  fontSize: "18px",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  fontWeight: "700",
  color: "#18181b",
  margin: "4px 0 0 0",
};

const cardSection: React.CSSProperties = {
  backgroundColor: "#fafafa",
  borderRadius: "8px",
  padding: "16px",
  border: "1px solid #e4e4e7",
  marginBottom: "20px",
};

const sectionHeading: React.CSSProperties = {
  fontSize: "15px",
  fontWeight: "700",
  color: "#18181b",
  margin: "0 0 12px 0",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
};

const gridRow: React.CSSProperties = {
  display: "flex",
  gap: "16px",
  flexWrap: "wrap",
};

const gridCol: React.CSSProperties = {
  flex: "1 1 240px",
};

const detailLabel: React.CSSProperties = {
  fontSize: "11px",
  textTransform: "uppercase",
  fontWeight: "600",
  color: "#71717a",
  margin: "0 0 4px 0",
};

const detailValue: React.CSSProperties = {
  fontSize: "13px",
  lineHeight: "1.4",
  color: "#18181b",
  margin: "0 0 8px 0",
};

const detailMeta: React.CSSProperties = {
  fontSize: "12px",
  color: "#52525b",
  margin: "2px 0",
};

const highlightPayment: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: "700",
  color: "#15803d",
  margin: "0 0 2px 0",
};

const itemRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  padding: "10px 0",
  borderBottom: "1px solid #e4e4e7",
};

const itemTitle: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#18181b",
  margin: "0 0 2px 0",
};

const itemCode: React.CSSProperties = {
  fontSize: "11px",
  color: "#71717a",
  margin: "0 0 6px 0",
  fontFamily: "ui-monospace, monospace",
};

const itemPrice: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#18181b",
  margin: 0,
};

const optionsContainer: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "4px",
  margin: "4px 0",
};

const optionTag: React.CSSProperties = {
  backgroundColor: "#e4e4e7",
  color: "#27272a",
  fontSize: "11px",
  padding: "2px 6px",
  borderRadius: "4px",
  display: "inline-block",
  marginRight: "4px",
  marginBottom: "4px",
};

const adjustmentsContainer: React.CSSProperties = {
  marginTop: "4px",
};

const adjustmentText: React.CSSProperties = {
  fontSize: "12px",
  color: "#4b5563",
  margin: "2px 0",
};

const assemblyText: React.CSSProperties = {
  fontSize: "12px",
  fontWeight: "600",
  color: "#0369a1",
  marginTop: "4px",
  marginBottom: "2px",
};

const summaryRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  padding: "4px 0",
};

const summaryLabel: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: 0,
};

const summaryValue: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: "600",
  color: "#18181b",
  margin: 0,
};

const summaryValueFree: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: "700",
  color: "#15803d",
  margin: 0,
};

const totalHighlightBox: React.CSSProperties = {
  backgroundColor: "#f4fdf4",
  border: "1px solid #bbf7d0",
  borderRadius: "6px",
  padding: "12px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginTop: "8px",
};

const totalMainLabel: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#14532d",
  margin: 0,
};

const totalSubLabel: React.CSSProperties = {
  fontSize: "11px",
  color: "#166534",
  margin: "2px 0 0 0",
};

const totalMainValue: React.CSSProperties = {
  fontSize: "18px",
  fontWeight: "800",
  color: "#14532d",
  margin: 0,
};

const assemblyTotalBox: React.CSSProperties = {
  backgroundColor: "#f0f9ff",
  border: "1px solid #bae6fd",
  borderRadius: "6px",
  padding: "8px 12px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginTop: "8px",
};

const assemblyTotalLabel: React.CSSProperties = {
  fontSize: "12px",
  color: "#0369a1",
  fontWeight: "600",
  margin: 0,
};

const assemblyTotalValue: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: "700",
  color: "#0369a1",
  margin: 0,
};

const ctaSection: React.CSSProperties = {
  textAlign: "center",
  padding: "12px 0 20px 0",
};

const ctaButton: React.CSSProperties = {
  backgroundColor: "#18181b",
  color: "#ffffff",
  fontSize: "14px",
  fontWeight: "600",
  padding: "12px 28px",
  borderRadius: "6px",
  textDecoration: "none",
  display: "inline-block",
};

const ctaSubtext: React.CSSProperties = {
  fontSize: "11px",
  color: "#71717a",
  marginTop: "10px",
};

const inlineLink: React.CSSProperties = {
  color: "#2563eb",
  textDecoration: "underline",
};

const footerSection: React.CSSProperties = {
  paddingTop: "8px",
};

const footerHeading: React.CSSProperties = {
  fontSize: "13px",
  fontWeight: "700",
  color: "#18181b",
  margin: "0 0 6px 0",
};

const footerParagraph: React.CSSProperties = {
  fontSize: "12px",
  lineHeight: "1.6",
  color: "#52525b",
  margin: "0 0 12px 0",
};

const footerNote: React.CSSProperties = {
  fontSize: "11px",
  lineHeight: "1.5",
  color: "#71717a",
  margin: "0 0 12px 0",
};

const copyright: React.CSSProperties = {
  fontSize: "11px",
  color: "#a1a1aa",
  textAlign: "center",
  margin: 0,
};
