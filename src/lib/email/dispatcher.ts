import "server-only";

import type { ReactElement } from "react";

import type { OrderSnapshotDraft } from "@/lib/orders/foundation";
import type { OrderPaymentMethod, OrderStatus } from "@/types/database";
import { getAppUrl, getEmailFrom, getResendClient } from "./resend";
import { OrderConfirmationEmail } from "./templates/order-confirmation";
import { OrderStatusUpdateEmail } from "./templates/order-status-update";
import { AdminOrderAlertEmail } from "./templates/admin-order-alert";

export type SendEmailResult = {
  ok: boolean;
  messageId?: string;
  error?: string;
  skipped?: boolean;
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

async function deliverReactEmail(params: {
  contextLabel: string;
  orderReference: string;
  recipient: string;
  subject: string;
  react: ReactElement;
}): Promise<SendEmailResult> {
  const { contextLabel, orderReference, recipient, subject, react } = params;

  const resend = getResendClient();
  if (!resend) {
    console.warn(
      `[email] ${contextLabel} skipped for ${orderReference}: RESEND_API_KEY environment variable is not configured.`,
    );
    return { ok: false, skipped: true, error: "RESEND_API_KEY not configured" };
  }

  try {
    const from = getEmailFrom();
    const { data, error } = await resend.emails.send({
      from,
      to: recipient,
      subject,
      react,
    });

    if (error) {
      console.error(
        `[email] Resend API error sending ${contextLabel} for ${orderReference}: ${error.name} - ${error.message}`,
      );
      return { ok: false, error: error.message };
    }

    return { ok: true, messageId: data?.id };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error(
      `[email] Unexpected failure sending ${contextLabel} for ${orderReference}: ${errorMessage}`,
    );
    return { ok: false, error: errorMessage };
  }
}

/**
 * Dispatches an order confirmation email to the customer upon successful order placement.
 * Non-blocking: catches and logs all errors, never throwing or failing the checkout flow.
 */
export async function sendOrderConfirmationEmail(params: {
  orderReference: string;
  snapshot: OrderSnapshotDraft;
}): Promise<SendEmailResult> {
  const { orderReference, snapshot } = params;
  const recipient = snapshot.order.customerEmail?.trim();

  if (!recipient || !isValidEmail(recipient)) {
    console.warn(
      `[email] Order confirmation skipped for ${orderReference}: invalid or missing recipient email.`,
    );
    return { ok: false, error: "Invalid recipient email address" };
  }

  return deliverReactEmail({
    contextLabel: "Order confirmation",
    orderReference,
    recipient,
    subject: `Order Confirmation: ${orderReference} - Baileys Furniture`,
    react: OrderConfirmationEmail({
      orderReference,
      snapshot,
      appUrl: getAppUrl(),
    }),
  });
}

/**
 * Dispatches a concise new-order alert email to the store owner / admin recipient.
 * Fail-soft: skips gracefully when ADMIN_ORDER_NOTIFICATION_EMAIL / OWNER_EMAIL is unset.
 */
export async function sendAdminOrderNotificationEmail(order: {
  orderReference: string;
  snapshot: OrderSnapshotDraft;
}): Promise<SendEmailResult> {
  const { orderReference, snapshot } = order;
  const recipient =
    process.env.ADMIN_ORDER_NOTIFICATION_EMAIL?.trim() ||
    process.env.OWNER_EMAIL?.trim();

  if (!recipient || !isValidEmail(recipient)) {
    return {
      ok: false,
      skipped: true,
      error: "ADMIN_ORDER_NOTIFICATION_EMAIL not configured or invalid",
    };
  }

  const totalPounds = (snapshot.order.orderPaymentTotalPence / 100).toFixed(2);
  const paymentLabel =
    snapshot.order.paymentMethod === "card" ? "Card" : "COD";

  return deliverReactEmail({
    contextLabel: "Admin order alert",
    orderReference,
    recipient,
    subject: `New Order ${orderReference} (£${totalPounds} • ${paymentLabel}) - Baileys Furniture`,
    react: AdminOrderAlertEmail({
      orderReference,
      snapshot,
      appUrl: getAppUrl(),
    }),
  });
}

/**
 * Dispatches an order status change notification email to the customer.
 * Non-blocking: catches and logs all errors, never failing status transitions.
 */
export async function sendOrderStatusUpdateEmail(params: {
  orderReference: string;
  customerFullName: string;
  customerEmail: string;
  deliveryPostcode: string;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  orderPaymentTotalPence: number;
  paymentMethod: OrderPaymentMethod;
}): Promise<SendEmailResult> {
  const {
    orderReference,
    customerFullName,
    customerEmail,
    deliveryPostcode,
    fromStatus,
    toStatus,
    orderPaymentTotalPence,
    paymentMethod,
  } = params;

  const recipient = customerEmail?.trim();
  if (!recipient || !isValidEmail(recipient)) {
    console.warn(
      `[email] Status update email skipped for ${orderReference}: invalid or missing recipient email.`,
    );
    return { ok: false, error: "Invalid recipient email address" };
  }

  let subject = `Order Update: ${orderReference} - Baileys Furniture`;
  if (toStatus === "confirmed") {
    subject = `Order Confirmed: ${orderReference} - Baileys Furniture`;
  } else if (toStatus === "delivered") {
    subject = `Order Delivered: ${orderReference} - Baileys Furniture`;
  } else if (toStatus === "cancelled") {
    subject = `Order Cancelled: ${orderReference} - Baileys Furniture`;
  }

  return deliverReactEmail({
    contextLabel: "Status update email",
    orderReference,
    recipient,
    subject,
    react: OrderStatusUpdateEmail({
      orderReference,
      customerFullName,
      deliveryPostcode,
      fromStatus,
      toStatus,
      orderPaymentTotalPence,
      paymentMethod,
      appUrl: getAppUrl(),
    }),
  });
}
