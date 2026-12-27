"use server";

import { revalidatePath } from "next/cache";
import { toSafeAdminActionError } from "@/lib/admin/action-errors";
import { updateOrderStatusForOwner } from "@/lib/admin/orders.server";
import { sendOrderStatusUpdateEmail } from "@/lib/email/dispatcher";
import type { OrderPaymentState, OrderStatus } from "@/types/database";

export type OrderStatusActionResult =
  | {
      ok: true;
      fromStatus: OrderStatus;
      toStatus: OrderStatus;
      paymentState: OrderPaymentState;
      refunded: boolean;
    }
  | { ok: false; error: string };

export async function updateOrderStatusAction(
  orderId: string,
  nextStatus: OrderStatus,
): Promise<OrderStatusActionResult> {
  try {
    const result = await updateOrderStatusForOwner(orderId, nextStatus);
    revalidatePath("/admin/orders/");

    if (result.fromStatus !== result.toStatus && result.order.customerEmail) {
      void sendOrderStatusUpdateEmail({
        orderReference: result.order.orderReference,
        customerFullName: result.order.customerFullName,
        customerEmail: result.order.customerEmail,
        deliveryPostcode: result.order.deliveryPostcode,
        fromStatus: result.fromStatus,
        toStatus: result.toStatus,
        orderPaymentTotalPence: result.order.orderPaymentTotalPence,
        paymentMethod: result.order.paymentMethod,
      });
    }

    return {
      ok: true,
      fromStatus: result.fromStatus,
      toStatus: result.toStatus,
      paymentState: result.paymentState,
      refunded: result.refunded,
    };
  } catch (error) {
    return {
      ok: false,
      error: toSafeAdminActionError(
        error,
        "Failed to update order status. Please try again.",
      ),
    };
  }
}
