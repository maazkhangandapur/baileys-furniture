import "server-only";

import type { GuestCheckoutDetails } from "@/lib/checkout/contract";
import { createOrderBackendClient } from "@/lib/orders/database.server";
import { createClient } from "@/lib/supabase/server";
import type {
  OrderItemConfigurationRow,
  OrderItemRow,
  OrderRow,
} from "@/types/database";
import {
  buildCustomerOrdersOrFilter,
  formatOrderDate,
  resolvePaymentBadge,
  resolveStatusStep,
  type CustomerOrder,
  type CustomerOrderItem,
} from "./customer-orders-shared";

export * from "./customer-orders-shared";

export type CustomerOrderLookup = Readonly<{
  userId?: string | null;
  email?: string | null;
}>;

export type CustomerOrdersQueryResult = Readonly<{
  orders: CustomerOrder[];
  error: string | null;
}>;

const CUSTOMER_ORDERS_SELECT = `
        id,
        order_reference,
        user_id,
        idempotency_key_hash,
        request_fingerprint,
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
        snapshot_locked,
        created_at,
        updated_at,
        order_items (
          id,
          order_id,
          line_position,
          product_id,
          product_code,
          product_name,
          quantity,
          cod_eligible_at_order,
          base_price_source_code,
          base_price_label,
          base_unit_price_pence,
          configured_unit_price_pence,
          configured_product_subtotal_pence,
          independent_addons_subtotal_pence,
          line_total_pence,
          created_at,
          order_item_configurations (
            id,
            order_item_id,
            display_order,
            option_group_id,
            option_group_code,
            option_group_label,
            option_value_id,
            option_value_key,
            option_value_label,
            selected_quantity,
            created_at
          )
        )
      `;

type OrderRowWithItems = OrderRow & {
  order_items: Array<
    OrderItemRow & {
      order_item_configurations: OrderItemConfigurationRow[];
    }
  >;
};

function mapRowToCustomerOrder(row: OrderRowWithItems): CustomerOrder {
  const { step, label: statusLabel } = resolveStatusStep(row.status);
  const paymentBadge = resolvePaymentBadge(
    row.payment_method,
    row.payment_requirement,
    row.order_payment_total_pence,
    row.payment_state,
  );

  const addressParts = [
    row.delivery_address_line_1,
    row.delivery_address_line_2,
    row.delivery_town_city,
    row.delivery_postcode,
  ].filter(Boolean);

  const items: CustomerOrderItem[] = (row.order_items ?? []).map((item) => ({
    id: item.id,
    productCode: item.product_code,
    productName: item.product_name,
    quantity: item.quantity,
    configuredUnitPricePence: item.configured_unit_price_pence,
    lineTotalPence: item.line_total_pence,
    configurations: (item.order_item_configurations ?? []).map((cfg) => ({
      id: cfg.id,
      groupLabel: cfg.option_group_label,
      valueLabel: cfg.option_value_label,
    })),
  }));

  return {
    id: row.id,
    orderReference: row.order_reference,
    status: row.status,
    statusLabel,
    statusStep: step,
    paymentMethod: row.payment_method,
    paymentState: row.payment_state,
    paymentBadge,
    customerFullName: row.customer_full_name,
    customerEmail: row.customer_email,
    deliveryAddressLine1: row.delivery_address_line_1,
    deliveryAddressLine2: row.delivery_address_line_2,
    deliveryTownCity: row.delivery_town_city,
    deliveryPostcode: row.delivery_postcode,
    formattedDeliveryAddress: addressParts.join(", "),
    merchandiseSubtotalPence: row.merchandise_subtotal_pence,
    deliveryChargePence: row.delivery_charge_pence,
    floorHandlingChargePence: row.floor_handling_charge_pence,
    orderPaymentTotalPence: row.order_payment_total_pence,
    assemblyTotalPence: row.assembly_total_pence,
    createdAt: row.created_at,
    formattedDate: formatOrderDate(row.created_at),
    items,
  };
}

function normalizeCustomerOrderLookup(
  input: string | CustomerOrderLookup,
): CustomerOrderLookup {
  if (typeof input === "string") {
    return { email: input };
  }
  return input;
}

export async function getCustomerOrdersWithStatus(
  lookupOrEmail: string | CustomerOrderLookup,
): Promise<CustomerOrdersQueryResult> {
  const lookup = normalizeCustomerOrderLookup(lookupOrEmail);
  const orFilter = buildCustomerOrdersOrFilter(lookup);
  if (!orFilter) {
    return { orders: [], error: null };
  }

  let primaryFailed = false;
  let rawRows: OrderRowWithItems[] | null = null;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("orders")
      .select(CUSTOMER_ORDERS_SELECT)
      .or(orFilter)
      .order("created_at", { ascending: false });

    if (error) {
      primaryFailed = true;
    } else if (data && data.length > 0) {
      rawRows = data as unknown as OrderRowWithItems[];
    }
  } catch {
    primaryFailed = true;
  }

  let backendFailed = false;
  if (!rawRows || rawRows.length === 0) {
    try {
      const backend = createOrderBackendClient();
      const { data, error } = await backend
        .from("orders")
        .select(CUSTOMER_ORDERS_SELECT)
        .or(orFilter)
        .order("created_at", { ascending: false });

      if (error) {
        backendFailed = true;
      } else if (data) {
        rawRows = data as unknown as OrderRowWithItems[];
      }
    } catch {
      backendFailed = true;
    }
  }

  if (rawRows) {
    return { orders: rawRows.map(mapRowToCustomerOrder), error: null };
  }

  if (primaryFailed && backendFailed) {
    return {
      orders: [],
      error:
        "We could not load your order history right now. Please refresh or try again shortly.",
    };
  }

  return { orders: [], error: null };
}

export async function getCustomerOrders(
  lookupOrEmail: string | CustomerOrderLookup,
): Promise<CustomerOrder[]> {
  const result = await getCustomerOrdersWithStatus(lookupOrEmail);
  if (result.error) {
    throw new Error(result.error);
  }
  return result.orders;
}

type AuthenticatedCheckoutUser = Readonly<{
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}>;

type ProfileAutofillRow = Readonly<{
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  town_city: string | null;
  postcode: string | null;
}>;

type LatestOrderAutofillRow = Pick<
  OrderRow,
  | "customer_full_name"
  | "customer_email"
  | "customer_mobile"
  | "delivery_address_line_1"
  | "delivery_address_line_2"
  | "delivery_town_city"
  | "delivery_postcode"
>;

export async function getCustomerCheckoutDefaults(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: AuthenticatedCheckoutUser,
): Promise<Partial<GuestCheckoutDetails>> {
  let profile: ProfileAutofillRow | null = null;
  try {
    const { data: profileData } = await supabase
      .from("profiles")
      .select(
        "first_name, last_name, phone, address_line_1, address_line_2, town_city, postcode",
      )
      .eq("id", user.id)
      .maybeSingle();

    if (profileData) {
      profile = profileData as ProfileAutofillRow;
    }
  } catch {
    // Fall back gracefully if profile lookup fails
  }

  let latestOrder: LatestOrderAutofillRow | null = null;
  const orFilter = buildCustomerOrdersOrFilter({
    userId: user.id,
    email: user.email,
  });

  if (orFilter) {
    try {
      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .select(
          "customer_full_name, customer_email, customer_mobile, delivery_address_line_1, delivery_address_line_2, delivery_town_city, delivery_postcode",
        )
        .or(orFilter)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!orderError && orderData) {
        latestOrder = orderData as LatestOrderAutofillRow;
      }
    } catch {
      // Standard client query failed; proceed to backend fallback
    }

    if (!latestOrder) {
      try {
        const backend = createOrderBackendClient();
        const { data: backendOrder, error: backendError } = await backend
          .from("orders")
          .select(
            "customer_full_name, customer_email, customer_mobile, delivery_address_line_1, delivery_address_line_2, delivery_town_city, delivery_postcode",
          )
          .or(orFilter)
          .neq("status", "cancelled")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!backendError && backendOrder) {
          latestOrder = backendOrder as LatestOrderAutofillRow;
        }
      } catch {
        // Backend client unavailable
      }
    }
  }

  const metaFirst =
    typeof user.user_metadata?.first_name === "string"
      ? user.user_metadata.first_name.trim()
      : "";
  const metaLast =
    typeof user.user_metadata?.last_name === "string"
      ? user.user_metadata.last_name.trim()
      : "";
  const metaPhone =
    typeof user.user_metadata?.phone === "string"
      ? user.user_metadata.phone.trim()
      : "";

  const resolvedFirst = profile?.first_name?.trim() || metaFirst;
  const resolvedLast = profile?.last_name?.trim() || metaLast;
  const profileFullName =
    resolvedFirst && resolvedFirst !== "Valued"
      ? `${resolvedFirst} ${resolvedLast}`.trim()
      : "";

  const hasProfileAddress = Boolean(
    profile?.address_line_1?.trim() ||
      profile?.town_city?.trim() ||
      profile?.postcode?.trim(),
  );

  return {
    fullName: profileFullName || latestOrder?.customer_full_name?.trim() || "",
    email: user.email?.trim() || latestOrder?.customer_email?.trim() || "",
    mobile:
      profile?.phone?.trim() ||
      latestOrder?.customer_mobile?.trim() ||
      metaPhone ||
      "",
    addressLine1: hasProfileAddress
      ? profile?.address_line_1?.trim() || ""
      : latestOrder?.delivery_address_line_1?.trim() || "",
    addressLine2: hasProfileAddress
      ? profile?.address_line_2?.trim() || ""
      : latestOrder?.delivery_address_line_2?.trim() || "",
    townCity: hasProfileAddress
      ? profile?.town_city?.trim() || ""
      : latestOrder?.delivery_town_city?.trim() || "",
    postcode: hasProfileAddress
      ? profile?.postcode?.trim() || ""
      : latestOrder?.delivery_postcode?.trim() || "",
  };
}
