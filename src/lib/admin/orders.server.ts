import "server-only";

import { createOrderBackendClient } from "@/lib/orders/database.server";
import { createClient } from "@/lib/supabase/server";
import type {
  OrderItemAdjustmentRow,
  OrderItemAssemblyRow,
  OrderItemConfigurationRow,
  OrderItemRow,
  OrderPaymentMethod,
  OrderPaymentRequirement,
  OrderPaymentState,
  OrderRow,
  OrderStatus,
  OrderStatusEventRow,
} from "@/types/database";
import {
  authorizeDeliveryZoneAdmin,
  type AuthenticatedAdminUser,
} from "./authorization";
import {
  executeOrderStatusTransition,
  type TransitionableOrderRecord,
  type UpdateOrderStatusResult,
} from "./order-status-transition";

export type { UpdateOrderStatusResult };

export type AdminOrderItemSummary = {
  id: string;
  product_code: string;
  product_name: string;
  quantity: number;
  configured_unit_price_pence: number;
  line_total_pence: number;
};

export type AdminOrderSummary = {
  id: string;
  order_reference: string;
  payment_intent_id: string | null;
  status: OrderStatus;
  payment_requirement: OrderPaymentRequirement;
  payment_method: OrderPaymentMethod;
  payment_state: OrderPaymentState;
  currency_code: "GBP";
  customer_full_name: string;
  customer_email: string;
  customer_mobile: string;
  delivery_address_line_1: string;
  delivery_address_line_2: string | null;
  delivery_town_city: string;
  delivery_postcode: string;
  delivery_floor_number: number;
  delivery_has_suitable_working_lift: boolean;
  delivery_instructions: string | null;
  merchandise_subtotal_pence: number;
  delivery_charge_pence: number;
  floor_handling_charge_pence: number;
  order_payment_total_pence: number;
  assembly_total_pence: number;
  created_at: string;
  updated_at: string;
  order_items: AdminOrderItemSummary[];
};

export type AdminOrderItemDetail = OrderItemRow & {
  order_item_configurations: OrderItemConfigurationRow[];
  order_item_adjustments: OrderItemAdjustmentRow[];
  order_item_assembly: OrderItemAssemblyRow | null;
};

export type AdminOrderDetail = OrderRow & {
  order_items: AdminOrderItemDetail[];
  order_status_events: OrderStatusEventRow[];
};

export async function getOrderAdminContext() {
  const supabase = await createClient();
  const user = await authorizeDeliveryZoneAdmin({
    async getAuthenticatedUser(): Promise<AuthenticatedAdminUser | null> {
      const { data, error } = await supabase.auth.getUser();
      if (error) return null;
      return data.user ? { id: data.user.id } : null;
    },
    async isConfiguredOwner(): Promise<boolean> {
      const { data, error } = await supabase.rpc("is_delivery_zone_owner");
      if (error) throw error;
      return data === true;
    },
  });
  return { supabase, user };
}

export async function listOrdersForOwner(): Promise<AdminOrderSummary[]> {
  const { supabase } = await getOrderAdminContext();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
      id,
      order_reference,
      payment_intent_id,
      status,
      payment_requirement,
      payment_method,
      payment_state,
      currency_code,
      customer_full_name,
      customer_email,
      customer_mobile,
      delivery_address_line_1,
      delivery_address_line_2,
      delivery_town_city,
      delivery_postcode,
      delivery_floor_number,
      delivery_has_suitable_working_lift,
      delivery_instructions,
      merchandise_subtotal_pence,
      delivery_charge_pence,
      floor_handling_charge_pence,
      order_payment_total_pence,
      assembly_total_pence,
      created_at,
      updated_at,
      order_items (
        id,
        product_code,
        product_name,
        quantity,
        configured_unit_price_pence,
        line_total_pence
      )
    `,
    )
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Orders could not be loaded: ${error.message}`);
  }

  return (data as unknown as AdminOrderSummary[]) ?? [];
}

export async function getOrderDetailForOwner(
  orderReference: string,
): Promise<AdminOrderDetail | null> {
  const { supabase } = await getOrderAdminContext();
  const { data, error } = await supabase
    .from("orders")
    .select(
      `
      *,
      order_items (
        *,
        order_item_configurations (*),
        order_item_adjustments (*),
        order_item_assembly (*)
      ),
      order_status_events (*)
    `,
    )
    .eq("order_reference", orderReference.trim().toUpperCase())
    .maybeSingle();

  if (error) {
    throw new Error(`Order detail could not be loaded: ${error.message}`);
  }

  if (!data) return null;

  const rawOrder = data as unknown as Record<string, unknown>;
  const rawItems = (rawOrder.order_items as unknown as Array<Record<string, unknown>>) ?? [];

  const items: AdminOrderItemDetail[] = rawItems.map((item) => {
    const assemblyRaw = item.order_item_assembly;
    const assembly: OrderItemAssemblyRow | null = Array.isArray(assemblyRaw)
      ? ((assemblyRaw[0] as OrderItemAssemblyRow) ?? null)
      : ((assemblyRaw as OrderItemAssemblyRow) ?? null);

    const configs = (
      (item.order_item_configurations as OrderItemConfigurationRow[]) ?? []
    ).sort((a, b) => a.display_order - b.display_order);

    return {
      ...(item as unknown as OrderItemRow),
      order_item_configurations: configs,
      order_item_adjustments:
        (item.order_item_adjustments as OrderItemAdjustmentRow[]) ?? [],
      order_item_assembly: assembly,
    };
  });

  const rawEvents =
    (rawOrder.order_status_events as OrderStatusEventRow[]) ?? [];
  const events = [...rawEvents].sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  return {
    ...(rawOrder as unknown as OrderRow),
    order_items: items,
    order_status_events: events,
  };
}

export async function updateOrderStatusForOwner(
  orderId: string,
  nextStatus: OrderStatus,
): Promise<UpdateOrderStatusResult> {
  const { supabase } = await getOrderAdminContext();

  return executeOrderStatusTransition(orderId, nextStatus, {
    async fetchOrder(id) {
      const { data: currentOrder, error: fetchError } = await supabase
        .from("orders")
        .select(
          "id, order_reference, status, customer_full_name, customer_email, delivery_postcode, order_payment_total_pence, payment_method, payment_state, payment_intent_id",
        )
        .eq("id", id)
        .maybeSingle();

      if (fetchError || !currentOrder) {
        return null;
      }

      return currentOrder as unknown as TransitionableOrderRecord;
    },

    async createStripeRefund({ paymentIntentId, idempotencyKey }) {
      const { stripe } = await import("@/lib/stripe");
      await stripe.refunds.create(
        { payment_intent: paymentIntentId },
        { idempotencyKey },
      );
    },

    async markCardOrderCancelledAndRefunded(id) {
      const { error: refundRpcError } = await supabase.rpc(
        "cancel_and_refund_card_order",
        { p_order_id: id },
      );

      if (!refundRpcError) {
        return;
      }

      const backend = createOrderBackendClient();
      const { error: backendRefundError } = await backend.rpc(
        "cancel_and_refund_card_order",
        { p_order_id: id },
      );

      if (backendRefundError) {
        throw new Error(
          `Stripe refund succeeded, but order status update failed: ${backendRefundError.message}`,
        );
      }
    },

    async transitionOrderStatus(id, status) {
      // 1. Attempt update via authoritative transition RPC
      const { error: rpcError } = await supabase.rpc(
        "transition_order_status",
        {
          p_order_id: id,
          p_next_status: status,
        },
      );
      if (!rpcError) return;

      // 2. Attempt update with authenticated owner client
      const { error: updateError } = await supabase
        .from("orders")
        .update({ status })
        .eq("id", id);
      if (!updateError) return;

      // 3. Fallback to backend client with verified owner context
      const backend = createOrderBackendClient();
      const { error: backendError } = await backend
        .from("orders")
        .update({ status })
        .eq("id", id);

      if (backendError) {
        throw new Error(`Failed to update order status: ${backendError.message}`);
      }
    },
  });
}

