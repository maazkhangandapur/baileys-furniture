import "server-only";

import { createOrderBackendClient } from "./database.server";
import { normalizeUkPostcode } from "../checkout/delivery";
import type { OrderPaymentState, OrderStatus } from "./foundation";
import type { OrderPaymentMethod } from "@/types/database";

export type PublicTrackingItem = Readonly<{
  productName: string;
  quantity: number;
  lineTotalPence: number;
}>;

export type PublicTrackingResult = Readonly<{
  orderReference: string;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  paymentState: OrderPaymentState;
  customerFirstName: string;
  deliveryTownCity: string;
  deliveryPostcode: string;
  deliveryFloorNumber: number;
  deliveryHasSuitableWorkingLift: boolean;
  orderPaymentTotalPence: number;
  assemblyTotalPence: number;
  createdAt: string;
  items: readonly PublicTrackingItem[];
}>;

const ORDER_REFERENCE_PATTERN = /^BF-[0-9A-F]{4}(?:-[0-9A-F]{4}){3}$/i;

export async function getPublicOrderTracking(
  rawReference: string,
  rawPostcode: string,
): Promise<PublicTrackingResult | null> {
  const cleanRef = rawReference.trim().toUpperCase();
  if (!ORDER_REFERENCE_PATTERN.test(cleanRef)) {
    return null;
  }

  const normalizedWithSpace = normalizeUkPostcode(rawPostcode);
  if (!normalizedWithSpace) {
    return null;
  }

  const compactPostcode = normalizedWithSpace.replace(/\s+/g, "");

  const backend = createOrderBackendClient();
  const { data, error } = await backend
    .from("orders")
    .select(
      `
      id,
      order_reference,
      status,
      payment_method,
      payment_state,
      customer_full_name,
      delivery_town_city,
      delivery_postcode,
      delivery_floor_number,
      delivery_has_suitable_working_lift,
      order_payment_total_pence,
      assembly_total_pence,
      created_at,
      order_items (
        product_name,
        quantity,
        line_total_pence
      )
    `,
    )
    .eq("order_reference", cleanRef)
    .maybeSingle();

  if (error) {
    console.error("Order tracking lookup failed:", error.message, error.details);
    return null;
  }

  if (!data) {
    return null;
  }

  // Dual-factor verification: Postcode must match the order's delivery postcode
  const storedPostcode = String(data.delivery_postcode ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

  if (storedPostcode !== compactPostcode) {
    return null;
  }

  const fullName = String(data.customer_full_name ?? "").trim();
  const firstName = fullName.split(/\s+/)[0] || "Valued Customer";

  const rawItems = (data.order_items as Array<{
    product_name: string;
    quantity: number;
    line_total_pence: number;
  }>) ?? [];

  const items: PublicTrackingItem[] = rawItems.map((item) => ({
    productName: item.product_name,
    quantity: item.quantity,
    lineTotalPence: item.line_total_pence,
  }));

  return {
    orderReference: data.order_reference,
    status: data.status as OrderStatus,
    paymentMethod: (data.payment_method as OrderPaymentMethod) ?? "cash_on_delivery",
    paymentState: (data.payment_state as OrderPaymentState) ?? "pending_collection",
    customerFirstName: firstName,
    deliveryTownCity: data.delivery_town_city,
    deliveryPostcode: normalizedWithSpace,
    deliveryFloorNumber: data.delivery_floor_number,
    deliveryHasSuitableWorkingLift: data.delivery_has_suitable_working_lift,
    orderPaymentTotalPence: data.order_payment_total_pence,
    assemblyTotalPence: data.assembly_total_pence,
    createdAt: data.created_at,
    items,
  };
}
