import type {
  OrderPaymentMethod,
  OrderPaymentState,
  OrderStatus,
} from "@/types/database";

export type CustomerOrderItemConfiguration = Readonly<{
  id: string;
  groupLabel: string;
  valueLabel: string;
}>;

export type CustomerOrderItem = Readonly<{
  id: string;
  productCode: string;
  productName: string;
  quantity: number;
  configuredUnitPricePence: number;
  lineTotalPence: number;
  configurations: readonly CustomerOrderItemConfiguration[];
}>;

export type CustomerOrderPaymentBadge = Readonly<{
  label: string;
  isCod: boolean;
  amountDuePence: number;
}>;

export type CustomerOrderStatusStep = 1 | 2 | 3 | 4;

export type CustomerOrder = Readonly<{
  id: string;
  orderReference: string;
  status: OrderStatus;
  statusLabel: string;
  statusStep: CustomerOrderStatusStep;
  paymentMethod: OrderPaymentMethod;
  paymentState: OrderPaymentState;
  paymentBadge: CustomerOrderPaymentBadge;
  customerFullName: string;
  customerEmail: string;
  deliveryAddressLine1: string;
  deliveryAddressLine2: string | null;
  deliveryTownCity: string;
  deliveryPostcode: string;
  formattedDeliveryAddress: string;
  merchandiseSubtotalPence: number;
  deliveryChargePence: number;
  floorHandlingChargePence: number;
  orderPaymentTotalPence: number;
  assemblyTotalPence: number;
  createdAt: string;
  formattedDate: string;
  items: readonly CustomerOrderItem[];
}>;

export type CustomerDashboardStats = Readonly<{
  totalOrders: number;
  activeOrders: number;
  defaultPostcode: string | null;
}>;

export function formatPence(pence: number): string {
  const safePence = Number.isFinite(pence) ? Math.max(0, pence) : 0;
  return `£${(safePence / 100).toFixed(2)}`;
}

export function formatOrderDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return isoString;
  }
}

export function resolveStatusStep(status: OrderStatus): {
  step: CustomerOrderStatusStep;
  label: string;
} {
  switch (status) {
    case "new":
      return { step: 1, label: "Order Confirmed & Queued" };
    case "confirmed":
      return { step: 2, label: "Handcrafting in Workshop" };
    case "dispatched":
      return { step: 3, label: "Dispatched & With Courier" };
    case "delivered":
      return { step: 4, label: "Delivered to Room of Choice" };
    case "cancelled":
      return { step: 1, label: "Order Cancelled" };
    default:
      return { step: 1, label: "Processing" };
  }
}

export function resolvePaymentBadge(
  method: OrderPaymentMethod | string,
  paymentRequirement: string,
  totalPence: number,
  state: OrderPaymentState,
): CustomerOrderPaymentBadge {
  const isCardMethod =
    method === "card" || method === "online" || method === "card_online";

  if (state === "refunded") {
    return {
      label: `Refunded (${formatPence(totalPence)})`,
      isCod: false,
      amountDuePence: 0,
    };
  }

  if (isCardMethod || (state === "paid" && method !== "cash_on_delivery")) {
    return {
      label:
        state === "paid"
          ? "Paid in Full via Card"
          : state === "failed"
            ? "Card Payment Failed"
            : "Paid by Card",
      isCod: false,
      amountDuePence: state === "paid" ? 0 : totalPence,
    };
  }

  const isCod =
    method === "cash_on_delivery" || paymentRequirement === "cod_eligible";

  if (isCod) {
    return {
      label:
        state === "paid"
          ? `Cash on Delivery (${formatPence(totalPence)} paid)`
          : `Cash on Delivery (${formatPence(totalPence)} due on arrival)`,
      isCod: true,
      amountDuePence: state === "paid" ? 0 : totalPence,
    };
  }

  return {
    label: "Paid by Card",
    isCod: false,
    amountDuePence: 0,
  };
}

export function computeCustomerStats(
  orders: readonly CustomerOrder[],
): CustomerDashboardStats {
  const totalOrders = orders.length;
  const activeOrders = orders.filter(
    (o) => o.status === "new" || o.status === "confirmed",
  ).length;
  const defaultPostcode = orders.length > 0 ? orders[0].deliveryPostcode : null;

  return {
    totalOrders,
    activeOrders,
    defaultPostcode,
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildCustomerOrdersOrFilter(input: {
  userId?: string | null;
  email?: string | null;
}): string | null {
  const cleanUserId =
    typeof input.userId === "string" && UUID_PATTERN.test(input.userId.trim())
      ? input.userId.trim()
      : "";
  const cleanEmail =
    typeof input.email === "string"
      ? input.email.trim().toLowerCase().replace(/["\\,\r\n()]/g, "")
      : "";

  const clauses: string[] = [];
  if (cleanUserId) {
    clauses.push(`user_id.eq.${cleanUserId}`);
  }
  if (cleanEmail) {
    clauses.push(`customer_email.ilike."${cleanEmail}"`);
  }

  return clauses.length > 0 ? clauses.join(",") : null;
}

