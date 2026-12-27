import type {
  OrderPaymentMethod,
  OrderPaymentState,
  OrderStatus,
} from "../../types/database.ts";
import { isValidOrderStatusTransition } from "../orders/foundation.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TransitionableOrderRecord = Readonly<{
  id: string;
  order_reference: string;
  status: OrderStatus;
  customer_full_name: string;
  customer_email: string;
  delivery_postcode: string;
  order_payment_total_pence: number;
  payment_method: OrderPaymentMethod;
  payment_state: OrderPaymentState;
  payment_intent_id?: string | null;
}>;

export type UpdateOrderStatusResult = {
  success: boolean;
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  paymentState: OrderPaymentState;
  refunded: boolean;
  order: {
    id: string;
    orderReference: string;
    customerFullName: string;
    customerEmail: string;
    deliveryPostcode: string;
    orderPaymentTotalPence: number;
    paymentMethod: OrderPaymentMethod;
  };
};

export type OrderStatusTransitionDependencies = Readonly<{
  fetchOrder: (orderId: string) => Promise<TransitionableOrderRecord | null>;
  createStripeRefund: (params: {
    paymentIntentId: string;
    idempotencyKey: string;
  }) => Promise<void>;
  markCardOrderCancelledAndRefunded: (orderId: string) => Promise<void>;
  transitionOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus,
  ) => Promise<void>;
}>;

export async function executeOrderStatusTransition(
  orderId: string,
  nextStatus: OrderStatus,
  deps: OrderStatusTransitionDependencies,
): Promise<UpdateOrderStatusResult> {
  if (typeof orderId !== "string" || !UUID_PATTERN.test(orderId.trim())) {
    throw new Error("Invalid order identifier.");
  }

  const currentOrder = await deps.fetchOrder(orderId);
  if (!currentOrder) {
    throw new Error("Order not found or could not be loaded.");
  }

  const fromStatus = currentOrder.status;

  if (!isValidOrderStatusTransition(fromStatus, nextStatus)) {
    throw new Error(
      `Cannot transition order from "${fromStatus}" to "${nextStatus}".`,
    );
  }

  const orderMeta = {
    id: currentOrder.id,
    orderReference: currentOrder.order_reference,
    customerFullName: currentOrder.customer_full_name,
    customerEmail: currentOrder.customer_email,
    deliveryPostcode: currentOrder.delivery_postcode,
    orderPaymentTotalPence: currentOrder.order_payment_total_pence,
    paymentMethod: currentOrder.payment_method,
  };

  if (fromStatus === nextStatus) {
    return {
      success: true,
      fromStatus,
      toStatus: nextStatus,
      paymentState: currentOrder.payment_state,
      refunded: false,
      order: orderMeta,
    };
  }

  const isCardPayment =
    currentOrder.payment_method === "card" ||
    currentOrder.payment_method === "online";

  const isPaidCardCancellation =
    nextStatus === "cancelled" &&
    isCardPayment &&
    currentOrder.payment_state === "paid";

  if (isPaidCardCancellation) {
    const paymentIntentId = currentOrder.payment_intent_id?.trim();
    if (!paymentIntentId) {
      throw new Error(
        "Cannot issue Stripe refund: this paid card order is missing its Stripe payment intent ID.",
      );
    }

    try {
      await deps.createStripeRefund({
        paymentIntentId,
        idempotencyKey: `refund-order-${currentOrder.id}`,
      });
    } catch (error) {
      const detail =
        error instanceof Error ? error.message : "Stripe refund request failed.";
      throw new Error(`Stripe refund failed (${detail}). Order was not cancelled.`);
    }

    await deps.markCardOrderCancelledAndRefunded(currentOrder.id);

    return {
      success: true,
      fromStatus,
      toStatus: "cancelled",
      paymentState: "refunded",
      refunded: true,
      order: orderMeta,
    };
  }

  await deps.transitionOrderStatus(currentOrder.id, nextStatus);

  return {
    success: true,
    fromStatus,
    toStatus: nextStatus,
    paymentState: currentOrder.payment_state,
    refunded: false,
    order: orderMeta,
  };
}
