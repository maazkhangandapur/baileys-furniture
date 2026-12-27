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
import type { OrderPaymentMethod, OrderStatus } from "@/types/database";

export type OrderStatusUpdateEmailProps = {
  orderReference: string;
  customerFullName: string;
  deliveryPostcode: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  orderPaymentTotalPence: number;
  paymentMethod: OrderPaymentMethod;
  appUrl?: string;
};

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

function getStatusDetails(status: OrderStatus) {
  switch (status) {
    case "confirmed":
      return {
        badgeText: "ORDER CONFIRMED",
        badgeBg: "#e0f2fe",
        badgeColor: "#0369a1",
        title: "Your order is confirmed!",
        description:
          "Good news! Our dispatch team has reviewed and confirmed your order. Your items are now scheduled for routing and dispatch.",
        nextSteps:
          "Our driver will contact you by telephone or text prior to delivery to confirm your expected delivery window. Please ensure someone is present at your delivery address.",
      };
    case "dispatched":
      return {
        badgeText: "DISPATCHED",
        badgeBg: "#f3e8ff",
        badgeColor: "#6b21a8",
        title: "Your order is on its way!",
        description:
          "Great news! Your handcrafted furniture has been carefully packed and dispatched with our delivery team.",
        nextSteps:
          "Our courier team will contact you shortly to coordinate arrival. Please ensure someone is available at the delivery address.",
      };
    case "delivered":
      return {
        badgeText: "DELIVERED",
        badgeBg: "#dcfce7",
        badgeColor: "#15803d",
        title: "Your order has been delivered!",
        description:
          "Your furniture order has been marked as completed by our driver. We hope you love your new furniture!",
        nextSteps:
          "If you have any feedback or require assistance with your new items, please reply directly to this email.",
      };
    case "cancelled":
      return {
        badgeText: "CANCELLED",
        badgeBg: "#fee2e2",
        badgeColor: "#b91c1c",
        title: "Your order has been cancelled",
        description:
          "Your order has been cancelled per your request or dispatch review.",
        nextSteps:
          "If this was unexpected or if you have any questions, please contact our support team immediately by replying to this email. For card orders, any Stripe refund is processed automatically back to your original payment method.",
      };
    default:
      return {
        badgeText: "STATUS UPDATED",
        badgeBg: "#f4f4f5",
        badgeColor: "#18181b",
        title: "Order status update",
        description: `Your order status has changed to ${status}.`,
        nextSteps:
          "You can view live status and delivery details anytime using the link below.",
      };
  }
}

export function OrderStatusUpdateEmail({
  orderReference,
  customerFullName,
  deliveryPostcode,
  fromStatus,
  toStatus,
  orderPaymentTotalPence,
  paymentMethod,
  appUrl = "https://baileysfurniture.co.uk",
}: OrderStatusUpdateEmailProps) {
  const details = getStatusDetails(toStatus);
  const trackingUrl = `${appUrl}/track-order/?ref=${encodeURIComponent(
    orderReference,
  )}&postcode=${encodeURIComponent(deliveryPostcode)}`;

  return (
    <Html>
      <Head />
      <Preview>
        {details.title} - Order {orderReference}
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

          {/* Status Badge & Title */}
          <Section style={contentSection}>
            <div style={{ textAlign: "center", marginBottom: "16px" }}>
              <span
                style={{
                  ...badgeStyle,
                  backgroundColor: details.badgeBg,
                  color: details.badgeColor,
                }}
              >
                {details.badgeText}
              </span>
            </div>

            <Heading as="h2" style={greetingHeading}>
              {details.title}
            </Heading>
            <Text style={paragraph}>Hello {customerFullName},</Text>
            <Text style={paragraph}>{details.description}</Text>
            <Text style={transitionText}>
              Status updated from <span style={capitalize}>{fromStatus}</span> to{" "}
              <strong style={capitalize}>{toStatus}</strong>.
            </Text>

            <Section style={referenceBox}>
              <Text style={referenceLabel}>Order Reference</Text>
              <Text style={referenceNumber}>{orderReference}</Text>
              <Text style={postcodeLabel}>Delivery Postcode: {deliveryPostcode}</Text>
            </Section>
          </Section>

          {/* Payment Notice (if applicable for confirmed orders) */}
          {toStatus === "confirmed" && paymentMethod === "cash_on_delivery" ? (
            <Section style={paymentNoticeBox}>
              <Heading as="h3" style={paymentNoticeHeading}>
                Cash on Delivery Reminder
              </Heading>
              <Text style={paymentNoticeText}>
                Total amount to pay driver upon delivery:{" "}
                <strong>{formatPence(orderPaymentTotalPence)}</strong>
              </Text>
              <Text style={paymentNoticeSubtext}>
                Please ensure exact cash is ready for the driver on delivery day.
              </Text>
            </Section>
          ) : null}

          {/* Next Steps */}
          <Section style={cardSection}>
            <Heading as="h3" style={sectionHeading}>
              Important Information
            </Heading>
            <Text style={cardText}>{details.nextSteps}</Text>
          </Section>

          {/* CTA */}
          <Section style={ctaSection}>
            <Button style={ctaButton} href={trackingUrl}>
              View Live Tracking & Details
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
            <Text style={footerNote}>
              Need assistance? Contact our dispatch team by replying to this email or
              writing to{" "}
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

const contentSection: React.CSSProperties = {
  marginBottom: "20px",
  textAlign: "center",
};

const badgeStyle: React.CSSProperties = {
  fontSize: "12px",
  fontWeight: "700",
  letterSpacing: "0.06em",
  padding: "4px 12px",
  borderRadius: "9999px",
  display: "inline-block",
  textTransform: "uppercase",
};

const greetingHeading: React.CSSProperties = {
  fontSize: "20px",
  fontWeight: "700",
  color: "#18181b",
  margin: "0 0 12px 0",
};

const paragraph: React.CSSProperties = {
  fontSize: "14px",
  lineHeight: "1.5",
  color: "#3f3f46",
  margin: "0 0 12px 0",
};

const transitionText: React.CSSProperties = {
  fontSize: "13px",
  color: "#52525b",
  margin: "0 0 12px 0",
};

const capitalize: React.CSSProperties = {
  textTransform: "capitalize",
};

const referenceBox: React.CSSProperties = {
  backgroundColor: "#f4f4f5",
  borderRadius: "6px",
  padding: "12px 16px",
  textAlign: "center",
  border: "1px solid #e4e4e7",
  marginTop: "16px",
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
  margin: "4px 0 2px 0",
};

const postcodeLabel: React.CSSProperties = {
  fontSize: "12px",
  color: "#52525b",
  margin: 0,
};

const paymentNoticeBox: React.CSSProperties = {
  backgroundColor: "#f0fdf4",
  border: "1px solid #bbf7d0",
  borderRadius: "8px",
  padding: "16px",
  marginBottom: "20px",
  textAlign: "center",
};

const paymentNoticeHeading: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#15803d",
  margin: "0 0 6px 0",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const paymentNoticeText: React.CSSProperties = {
  fontSize: "14px",
  color: "#166534",
  margin: "0 0 4px 0",
};

const paymentNoticeSubtext: React.CSSProperties = {
  fontSize: "12px",
  color: "#15803d",
  margin: 0,
};

const cardSection: React.CSSProperties = {
  backgroundColor: "#fafafa",
  borderRadius: "8px",
  padding: "16px",
  border: "1px solid #e4e4e7",
  marginBottom: "20px",
};

const sectionHeading: React.CSSProperties = {
  fontSize: "14px",
  fontWeight: "700",
  color: "#18181b",
  margin: "0 0 8px 0",
  textTransform: "uppercase",
  letterSpacing: "0.03em",
};

const cardText: React.CSSProperties = {
  fontSize: "13px",
  lineHeight: "1.5",
  color: "#3f3f46",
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
  textAlign: "center",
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
  margin: 0,
};
