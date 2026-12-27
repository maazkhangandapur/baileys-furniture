"use server";

import { revalidatePath } from "next/cache";
import { updateOrderStatusForOwner } from "@/lib/admin/orders.server";
import type { OrderStatus } from "@/types/database";

export type OrderStatusActionResult =
  | { ok: true; fromStatus: OrderStatus; toStatus: OrderStatus }
  | { ok: false; error: string };

export async function updateOrderStatusAction(
  orderId: string,
  nextStatus: OrderStatus,
): Promise<OrderStatusActionResult> {
  try {
    const result = await updateOrderStatusForOwner(orderId, nextStatus);
    revalidatePath("/admin/orders/");
    return { ok: true, fromStatus: result.fromStatus, toStatus: result.toStatus };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to update order status.",
    };
  }
}
