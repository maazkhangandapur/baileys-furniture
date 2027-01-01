"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminOrderSummary } from "@/lib/admin/orders.server";
import type { OrderPaymentState, OrderStatus } from "@/types/database";
import { updateOrderStatusAction } from "@/app/admin/orders/actions";

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

function formatPence(pence: number): string {
  return gbp.format(pence / 100);
}

function formatDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    return new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/London",
    }).format(date);
  } catch {
    return isoDate;
  }
}

function isCardOrder(order: Pick<AdminOrderSummary, "payment_method">): boolean {
  return order.payment_method === "card" || order.payment_method === "online";
}

function isPaidCardOrder(
  order: Pick<AdminOrderSummary, "payment_method" | "payment_state">,
): boolean {
  return isCardOrder(order) && order.payment_state === "paid";
}

function getPaymentBadgeInfo(
  order: Pick<AdminOrderSummary, "payment_method" | "payment_state">,
): { label: string; className: string } {
  if (order.payment_state === "refunded") {
    return {
      label: "Refunded",
      className: "border-stone-200 bg-stone-100 text-stone-700",
    };
  }
  if (isCardOrder(order)) {
    if (order.payment_state === "paid") {
      return {
        label: "Paid by Card",
        className: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    }
    if (order.payment_state === "failed") {
      return {
        label: "Card Failed",
        className: "border-red-200 bg-red-50 text-red-800",
      };
    }
    return {
      label: "Card (Pending)",
      className: "border-blue-200 bg-blue-50 text-blue-800",
    };
  }
  return {
    label: "COD",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  };
}

const statusStyles: Record<
  OrderStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  new: {
    label: "New",
    bg: "bg-amber-50",
    text: "text-amber-800",
    border: "border-amber-200",
  },
  confirmed: {
    label: "Confirmed",
    bg: "bg-blue-50",
    text: "text-blue-800",
    border: "border-blue-200",
  },
  dispatched: {
    label: "Dispatched",
    bg: "bg-purple-50",
    text: "text-purple-800",
    border: "border-purple-200",
  },
  delivered: {
    label: "Delivered",
    bg: "bg-emerald-50",
    text: "text-emerald-800",
    border: "border-emerald-200",
  },
  cancelled: {
    label: "Cancelled",
    bg: "bg-stone-100",
    text: "text-stone-700",
    border: "border-stone-200",
  },
};

export function OrdersDashboard({
  orders: initialOrders,
}: Readonly<{
  orders: readonly AdminOrderSummary[];
}>) {
  const router = useRouter();
  const [statusOverrides, setStatusOverrides] = useState<Record<string, OrderStatus>>({});
  const [paymentStateOverrides, setPaymentStateOverrides] = useState<
    Record<string, OrderPaymentState>
  >({});
  const [selectedStatus, setSelectedStatus] = useState<"all" | OrderStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectingOrderId, setInspectingOrderId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [statusPending, setStatusPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Derive orders with optimistic status & refund overrides applied
  const orders = useMemo(() => {
    return initialOrders.map((order) => {
      const statusOverride = statusOverrides[order.id];
      const paymentOverride = paymentStateOverrides[order.id];
      return statusOverride || paymentOverride
        ? {
            ...order,
            status: statusOverride ?? order.status,
            payment_state: paymentOverride ?? order.payment_state,
          }
        : order;
    });
  }, [initialOrders, statusOverrides, paymentStateOverrides]);

  // Derive currently inspected order reactively
  const inspectingOrder = useMemo(() => {
    if (!inspectingOrderId) return null;
    return orders.find((o) => o.id === inspectingOrderId) ?? null;
  }, [orders, inspectingOrderId]);

  // Status counts for tabs
  const counts = useMemo(() => {
    const res = {
      all: orders.length,
      new: 0,
      confirmed: 0,
      dispatched: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const o of orders) {
      if (o.status in res) {
        res[o.status as OrderStatus]++;
      }
    }
    return res;
  }, [orders]);

  // Financial summary metrics
  const metrics = useMemo(() => {
    const activeOrders = orders.filter(
      (o) => o.status !== "cancelled" && o.payment_state !== "refunded",
    );
    const totalOrderRevenue = activeOrders.reduce(
      (sum, o) => sum + o.order_payment_total_pence,
      0,
    );
    const totalCardRevenue = activeOrders
      .filter((o) => isCardOrder(o))
      .reduce((sum, o) => sum + o.order_payment_total_pence, 0);
    const totalCodRevenue = activeOrders
      .filter((o) => !isCardOrder(o))
      .reduce((sum, o) => sum + o.order_payment_total_pence, 0);

    const totalAssemblyValue = activeOrders.reduce(
      (sum, o) => sum + o.assembly_total_pence,
      0,
    );

    return {
      totalOrderRevenue,
      totalCardRevenue,
      totalCodRevenue,
      totalAssemblyValue,
    };
  }, [orders]);

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (selectedStatus !== "all" && order.status !== selectedStatus) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        order.order_reference,
        order.customer_full_name,
        order.customer_email,
        order.customer_mobile,
        order.delivery_postcode,
        order.delivery_town_city,
        order.delivery_address_line_1,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [orders, selectedStatus, searchQuery]);

  function copyTextToClipboard(text: string, label: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopyFeedback(label);
      setTimeout(() => setCopyFeedback(null), 2500);
    }
  }

  function confirmOrderCancellation(order: AdminOrderSummary): boolean {
    const prompt = isPaidCardOrder(order)
      ? `This order was paid by card (${formatPence(order.order_payment_total_pence)}). Cancelling will automatically issue a full Stripe refund to the customer. Continue?`
      : `Are you sure you want to cancel order ${order.order_reference}?`;
    return confirm(prompt);
  }

  async function handleStatusTransition(orderId: string, nextStatus: OrderStatus) {
    setStatusPending(true);
    setActionError(null);
    try {
      const result = await updateOrderStatusAction(orderId, nextStatus);
      if (!result.ok) {
        setActionError(result.error);
        return;
      }

      // Optimistic update
      setStatusOverrides((prev) => ({ ...prev, [orderId]: nextStatus }));
      if (result.paymentState) {
        setPaymentStateOverrides((prev) => ({
          ...prev,
          [orderId]: result.paymentState,
        }));
      }
      setCopyFeedback(
        result.refunded
          ? "Order cancelled & Stripe refund issued"
          : `Status updated to ${nextStatus.toUpperCase()}`,
      );
      setTimeout(() => setCopyFeedback(null), 3500);
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Status update failed.");
    } finally {
      setStatusPending(false);
    }
  }

  function getWhatsAppCustomerUrl(order: AdminOrderSummary): string {
    const cleanPhone = order.customer_mobile.replace(/[^0-9]/g, "");
    const paymentLine =
      order.payment_state === "refunded"
        ? `Order Total: ${formatPence(order.order_payment_total_pence)} (Refunded via Stripe)`
        : isCardOrder(order)
          ? `Total Paid by Card: ${formatPence(order.order_payment_total_pence)} (Paid Online)`
          : `Total to Pay on Delivery: ${formatPence(order.order_payment_total_pence)} (Cash on Delivery)`;

    const message = [
      `Hello ${order.customer_full_name},`,
      ``,
      `Thank you for your order with Baileys Furniture!`,
      `Order Reference: ${order.order_reference}`,
      paymentLine,
      order.assembly_total_pence > 0
        ? `Technician Assembly: ${formatPence(order.assembly_total_pence)} (payable directly to the technician)`
        : null,
      `Delivery Address: ${order.delivery_address_line_1}, ${order.delivery_town_city}, ${order.delivery_postcode}`,
      order.delivery_floor_number > 0
        ? `Floor: ${order.delivery_floor_number} (${order.delivery_has_suitable_working_lift ? "Working Lift" : "Stairs"})`
        : null,
      ``,
      `Your order is currently: ${order.status.toUpperCase()}. We will be in touch with your estimated delivery time slot.`,
      ``,
      `Best regards,`,
      `Baileys Furniture Team`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n");

    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  }

  function getEmailCustomerDetails(order: AdminOrderSummary) {
    const subject = `Baileys Furniture Order Update - ${order.order_reference}`;
    const paymentLines =
      order.payment_state === "refunded"
        ? [
            `Payment Method: Card (Stripe)`,
            `Payment Status: REFUNDED (${formatPence(order.order_payment_total_pence)})`,
          ]
        : isCardOrder(order)
          ? [
              `Payment Method: Paid by Card (Stripe)`,
              `Total Paid: ${formatPence(order.order_payment_total_pence)}`,
            ]
          : [
              `Payment Method: Cash on Delivery (COD)`,
              `Total Cash to Collect on Delivery: ${formatPence(order.order_payment_total_pence)}`,
            ];

    const message = [
      `Dear ${order.customer_full_name},`,
      ``,
      `Thank you for your order with Baileys Furniture.`,
      ``,
      `Order Reference: ${order.order_reference}`,
      `Order Status: ${order.status.toUpperCase()}`,
      ...paymentLines,
      order.assembly_total_pence > 0
        ? `Assembly Charge: ${formatPence(order.assembly_total_pence)} (payable directly to technician)`
        : null,
      ``,
      `Delivery Address:`,
      `${order.delivery_address_line_1}`,
      order.delivery_address_line_2 ? `${order.delivery_address_line_2}` : null,
      `${order.delivery_town_city}`,
      `${order.delivery_postcode}`,
      ``,
      `If you have any questions regarding your delivery, simply reply to this email.`,
      ``,
      `Warm regards,`,
      `Baileys Furniture Customer Support`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n");

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(order.customer_email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    const mailtoUrl = `mailto:${order.customer_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;

    return { subject, message, gmailUrl, mailtoUrl };
  }

  function generateDispatchSummary(order: AdminOrderSummary): string {
    const paymentSectionHeader = isCardOrder(order)
      ? `PAYMENT DETAILS (CARD - STRIPE):`
      : `PAYMENT DETAILS (COD):`;
    const paymentSummaryLine =
      order.payment_state === "refunded"
        ? `PAYMENT STATUS: REFUNDED (${formatPence(order.order_payment_total_pence)})`
        : isCardOrder(order)
          ? `TOTAL PAID BY CARD: ${formatPence(order.order_payment_total_pence)} (DO NOT COLLECT CASH)`
          : `TOTAL CASH TO COLLECT ON DELIVERY: ${formatPence(order.order_payment_total_pence)}`;

    const lines = [
      `BAILEYS FURNITURE - DISPATCH NOTE`,
      `Order Ref: ${order.order_reference}`,
      `Date: ${formatDate(order.created_at)}`,
      `Status: ${order.status.toUpperCase()}`,
      `----------------------------------------`,
      `CUSTOMER DETAILS:`,
      `Name: ${order.customer_full_name}`,
      `Phone: ${order.customer_mobile}`,
      `Email: ${order.customer_email}`,
      `----------------------------------------`,
      `DELIVERY ADDRESS:`,
      `${order.delivery_address_line_1}`,
      order.delivery_address_line_2 ? `${order.delivery_address_line_2}` : null,
      `${order.delivery_town_city}`,
      `${order.delivery_postcode}`,
      `Floor: ${order.delivery_floor_number === 0 ? "Ground Floor" : `Floor ${order.delivery_floor_number}`}`,
      `Working Lift: ${order.delivery_has_suitable_working_lift ? "Yes" : "No"}`,
      order.delivery_instructions
        ? `Customer Instructions: ${order.delivery_instructions}`
        : null,
      `----------------------------------------`,
      `ORDER ITEMS:`,
      ...order.order_items.map(
        (item, i) =>
          `${i + 1}. [${item.product_code}] ${item.product_name} x ${item.quantity} = ${formatPence(item.line_total_pence)}`,
      ),
      `----------------------------------------`,
      paymentSectionHeader,
      `Merchandise Subtotal: ${formatPence(order.merchandise_subtotal_pence)}`,
      `Delivery: ${formatPence(order.delivery_charge_pence)} (FREE)`,
      `Floor Handling: ${formatPence(order.floor_handling_charge_pence)}`,
      paymentSummaryLine,
      order.assembly_total_pence > 0
        ? `Technician Assembly: ${formatPence(order.assembly_total_pence)} (Collect directly by technician)`
        : `Assembly: Not requested`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n");

    return lines;
  }

  return (
    <div className="space-y-8">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Total Orders
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-neutral-950">
            {orders.length}
          </p>
          <p className="mt-1 text-xs text-neutral-600">All recorded orders</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
            New / Pending
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-amber-900">
            {counts.new}
          </p>
          <p className="mt-1 text-xs text-amber-700">Requires processing</p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Total Order Revenue
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-neutral-950">
            {formatPence(metrics.totalOrderRevenue)}
          </p>
          <p className="mt-1 text-xs text-neutral-600">
            Stripe Card &amp; Wallets: {formatPence(metrics.totalCardRevenue)}
            {metrics.totalCodRevenue > 0
              ? ` • Legacy COD: ${formatPence(metrics.totalCodRevenue)}`
              : ""}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Assembly Total
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-neutral-950">
            {formatPence(metrics.totalAssemblyValue)}
          </p>
          <p className="mt-1 text-xs text-neutral-600">Technician payable</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        {/* Status Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "all", label: "All", count: counts.all },
              { id: "new", label: "New", count: counts.new },
              { id: "confirmed", label: "Confirmed", count: counts.confirmed },
              { id: "dispatched", label: "Dispatched", count: counts.dispatched },
              { id: "delivered", label: "Delivered", count: counts.delivered },
              { id: "cancelled", label: "Cancelled", count: counts.cancelled },
            ] as const
          ).map((tab) => {
            const isActive = selectedStatus === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedStatus(tab.id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all ${
                  isActive
                    ? "bg-neutral-950 text-white shadow-xs"
                    : "bg-stone-100 text-neutral-700 hover:bg-stone-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-white text-neutral-800"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search input */}
        <div className="relative min-w-[280px]">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ref, customer, postcode…"
            className="w-full rounded-xl border border-stone-300 bg-[#faf9f6] px-4 py-2 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-neutral-950 focus:bg-white focus:outline-hidden"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-neutral-400 hover:text-neutral-700"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {/* Notifications / Toast banners */}
      {copyFeedback ? (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-medium text-emerald-900 transition-all">
          ✓ {copyFeedback}
        </div>
      ) : null}

      {actionError && !inspectingOrder ? (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900 transition-all">
          ⚠️ {actionError}
        </div>
      ) : null}

      {/* Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-semibold text-neutral-900">
              No orders found
            </p>
            <p className="mt-1 text-sm text-neutral-500">
              {searchQuery
                ? `No orders matching "${searchQuery}" in ${selectedStatus} status.`
                : `There are currently no orders in the "${selectedStatus}" view.`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold uppercase tracking-wider text-neutral-500">
                <tr>
                  <th scope="col" className="px-5 py-3.5">
                    Order Reference
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Customer
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Delivery & Floor
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Items
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Payment
                  </th>
                  <th scope="col" className="px-5 py-3.5">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {filteredOrders.map((order) => {
                  const style = statusStyles[order.status] ?? statusStyles.new;
                  const paymentBadge = getPaymentBadgeInfo(order);
                  const totalItemsCount = order.order_items.reduce(
                    (sum, item) => sum + item.quantity,
                    0,
                  );

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setInspectingOrderId(order.id)}
                      className="cursor-pointer transition-colors hover:bg-stone-50/80"
                    >
                      <td className="px-5 py-4 font-mono font-bold text-neutral-950">
                        <div className="flex flex-col">
                          <span>{order.order_reference}</span>
                          <span className="mt-0.5 text-xs font-normal font-sans text-neutral-500">
                            {formatDate(order.created_at)}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col">
                          <span className="font-semibold text-neutral-900">
                            {order.customer_full_name}
                          </span>
                          <span className="mt-0.5 text-xs text-neutral-500">
                            {order.customer_mobile}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-neutral-900">
                            {order.delivery_postcode}
                          </span>
                          <span className="mt-0.5 text-xs text-neutral-500">
                            {order.delivery_floor_number === 0
                              ? "Ground Floor"
                              : `Floor ${order.delivery_floor_number} (${order.delivery_has_suitable_working_lift ? "Lift" : "Stairs"})`}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-neutral-900">
                            {totalItemsCount} {totalItemsCount === 1 ? "item" : "items"}
                          </span>
                          <span className="mt-0.5 max-w-[180px] truncate text-xs text-neutral-500">
                            {order.order_items.map((i) => i.product_name).join(", ")}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <span className="font-bold text-neutral-950">
                            {formatPence(order.order_payment_total_pence)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${paymentBadge.className}`}
                          >
                            {paymentBadge.label}
                          </span>
                          {order.assembly_total_pence > 0 ? (
                            <span className="text-xs font-medium text-amber-800">
                              +{formatPence(order.assembly_total_pence)} tech cash
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
                        >
                          {style.label}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {order.status === "new" ? (
                            <button
                              type="button"
                              disabled={statusPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStatusTransition(order.id, "confirmed");
                              }}
                              className="rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-blue-800 disabled:opacity-50"
                            >
                              Confirm
                            </button>
                          ) : null}

                          {order.status === "confirmed" ? (
                            <button
                              type="button"
                              disabled={statusPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStatusTransition(order.id, "dispatched");
                              }}
                              className="rounded-lg bg-purple-700 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-purple-800 disabled:opacity-50"
                            >
                              Dispatch
                            </button>
                          ) : null}

                          {order.status === "dispatched" ? (
                            <button
                              type="button"
                              disabled={statusPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStatusTransition(order.id, "delivered");
                              }}
                              className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800 disabled:opacity-50"
                            >
                              Deliver
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectingOrderId(order.id);
                            }}
                            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-800 shadow-2xs hover:bg-stone-100"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Details Drawer / Modal */}
      {inspectingOrder ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setInspectingOrderId(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-stone-200 bg-stone-50 px-6 py-5">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-mono text-xl font-bold tracking-tight text-neutral-950">
                    {inspectingOrder.order_reference}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusStyles[inspectingOrder.status]?.bg} ${statusStyles[inspectingOrder.status]?.text} ${statusStyles[inspectingOrder.status]?.border}`}
                  >
                    {statusStyles[inspectingOrder.status]?.label}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPaymentBadgeInfo(inspectingOrder).className}`}
                  >
                    {getPaymentBadgeInfo(inspectingOrder).label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  Placed on {formatDate(inspectingOrder.created_at)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyTextToClipboard(
                      generateDispatchSummary(inspectingOrder),
                      "Dispatch Slip",
                    )
                  }
                  className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 shadow-2xs hover:bg-stone-50"
                >
                  📋 Copy Slip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInspectingOrderId(null);
                    setActionError(null);
                  }}
                  className="rounded-xl p-1.5 text-neutral-500 hover:bg-stone-200 hover:text-neutral-900"
                  aria-label="Close dialog"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
              {actionError ? (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900"
                >
                  <span>⚠️ {actionError}</span>
                  <button
                    type="button"
                    onClick={() => setActionError(null)}
                    aria-label="Dismiss error"
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    ✕
                  </button>
                </div>
              ) : null}

              {/* Interactive Status Transition Workflow Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/90 p-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Order Status Workflow
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-600">
                    Current stage:{" "}
                    <strong className="text-neutral-950 capitalize">
                      {inspectingOrder.status}
                    </strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {inspectingOrder.status === "new" ? (
                    <>
                      <button
                        type="button"
                        disabled={statusPending}
                        onClick={() =>
                          handleStatusTransition(inspectingOrder.id, "confirmed")
                        }
                        className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50"
                      >
                        {statusPending ? "Updating…" : "✓ Confirm Order"}
                      </button>
                      <button
                        type="button"
                        disabled={statusPending}
                        onClick={() => {
                          if (confirmOrderCancellation(inspectingOrder)) {
                            handleStatusTransition(inspectingOrder.id, "cancelled");
                          }
                        }}
                        className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {isPaidCardOrder(inspectingOrder)
                          ? "✕ Cancel & Refund"
                          : "✕ Cancel"}
                      </button>
                    </>
                  ) : null}

                  {inspectingOrder.status === "confirmed" ? (
                    <>
                      <button
                        type="button"
                        disabled={statusPending}
                        onClick={() =>
                          handleStatusTransition(inspectingOrder.id, "dispatched")
                        }
                        className="rounded-xl bg-purple-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-purple-800 disabled:opacity-50"
                      >
                        {statusPending ? "Updating…" : "✈ Mark Dispatched"}
                      </button>
                      <button
                        type="button"
                        disabled={statusPending}
                        onClick={() => {
                          if (confirmOrderCancellation(inspectingOrder)) {
                            handleStatusTransition(inspectingOrder.id, "cancelled");
                          }
                        }}
                        className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {isPaidCardOrder(inspectingOrder)
                          ? "✕ Cancel & Refund"
                          : "✕ Cancel"}
                      </button>
                    </>
                  ) : null}

                  {inspectingOrder.status === "dispatched" ? (
                    <>
                      <button
                        type="button"
                        disabled={statusPending}
                        onClick={() =>
                          handleStatusTransition(inspectingOrder.id, "delivered")
                        }
                        className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50"
                      >
                        {statusPending
                          ? "Updating…"
                          : isCardOrder(inspectingOrder)
                            ? "✓ Mark Delivered"
                            : "✓ Mark Delivered & Paid"}
                      </button>
                      <button
                        type="button"
                        disabled={statusPending}
                        onClick={() => {
                          if (confirmOrderCancellation(inspectingOrder)) {
                            handleStatusTransition(inspectingOrder.id, "cancelled");
                          }
                        }}
                        className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        {isPaidCardOrder(inspectingOrder)
                          ? "✕ Cancel & Refund"
                          : "✕ Cancel"}
                      </button>
                    </>
                  ) : null}

                  {inspectingOrder.status === "delivered" ? (
                    <span className="inline-flex items-center rounded-xl bg-emerald-100 px-3.5 py-1.5 text-xs font-bold text-emerald-800">
                      {isCardOrder(inspectingOrder)
                        ? "✓ Delivered (Paid by Card)"
                        : "✓ Delivered & COD Paid"}
                    </span>
                  ) : null}

                  {inspectingOrder.status === "cancelled" ? (
                    <span className="inline-flex items-center rounded-xl bg-stone-200 px-3.5 py-1.5 text-xs font-bold text-stone-700">
                      {inspectingOrder.payment_state === "refunded"
                        ? "✕ Cancelled & Refunded"
                        : "✕ Order Cancelled"}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Customer & Address Details */}
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Customer Information
                  </h3>
                  <div className="mt-3 space-y-2 text-sm">
                    <p className="font-bold text-neutral-950">
                      {inspectingOrder.customer_full_name}
                    </p>
                    <p className="text-neutral-700">
                      <span className="font-medium text-neutral-500">Phone: </span>
                      <a
                        href={`tel:${inspectingOrder.customer_mobile}`}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        {inspectingOrder.customer_mobile}
                      </a>
                    </p>
                    <p className="text-neutral-700">
                      <span className="font-medium text-neutral-500">Email: </span>
                      <a
                        href={`mailto:${inspectingOrder.customer_email}`}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        {inspectingOrder.customer_email}
                      </a>
                    </p>
                  </div>

                  {/* One-click Customer Communications */}
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-200 pt-3">
                    <a
                      href={getWhatsAppCustomerUrl(inspectingOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-[#20ba59]"
                    >
                      <span>💬 WhatsApp</span>
                    </a>

                    <a
                      href={getEmailCustomerDetails(inspectingOrder).gmailUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-1.5 text-xs font-bold text-red-900 shadow-2xs hover:bg-red-100"
                    >
                      <span>✉️ Open Gmail</span>
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        copyTextToClipboard(
                          `${getEmailCustomerDetails(inspectingOrder).subject}\n\n${getEmailCustomerDetails(inspectingOrder).message}`,
                          "Email text",
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-800 shadow-2xs hover:bg-stone-100"
                    >
                      <span>📋 Copy Email</span>
                    </button>

                    <a
                      href={`tel:${inspectingOrder.customer_mobile}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-800 shadow-2xs hover:bg-stone-100"
                    >
                      <span>📞 Call</span>
                    </a>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Delivery Address & Floor
                  </h3>
                  <div className="mt-3 space-y-1 text-sm text-neutral-800">
                    <p className="font-medium">
                      {inspectingOrder.delivery_address_line_1}
                    </p>
                    {inspectingOrder.delivery_address_line_2 ? (
                      <p>{inspectingOrder.delivery_address_line_2}</p>
                    ) : null}
                    <p>
                      {inspectingOrder.delivery_town_city},{" "}
                      <span className="font-bold">
                        {inspectingOrder.delivery_postcode}
                      </span>
                    </p>
                    <div className="mt-3 border-t border-stone-200 pt-2 text-xs">
                      <p>
                        <span className="font-semibold text-neutral-700">
                          Floor:{" "}
                        </span>
                        {inspectingOrder.delivery_floor_number === 0
                          ? "Ground Floor"
                          : `Floor ${inspectingOrder.delivery_floor_number}`}
                      </p>
                      <p className="mt-0.5">
                        <span className="font-semibold text-neutral-700">
                          Lift:{" "}
                        </span>
                        {inspectingOrder.delivery_has_suitable_working_lift
                          ? "Working lift available (No floor fee)"
                          : inspectingOrder.delivery_floor_number > 0
                            ? `No lift (${formatPence(inspectingOrder.floor_handling_charge_pence)} floor fee applied)`
                            : "Ground floor (No floor fee)"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Delivery Instructions (if provided) */}
              {inspectingOrder.delivery_instructions ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 text-sm">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    Special Delivery Instructions
                  </p>
                  <p className="mt-1 italic text-neutral-800">
                    &ldquo;{inspectingOrder.delivery_instructions}&rdquo;
                  </p>
                </div>
              ) : null}

              {/* Line Items */}
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  Ordered Items ({inspectingOrder.order_items.length})
                </h3>
                <div className="mt-3 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
                  {inspectingOrder.order_items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-4 text-sm"
                    >
                      <div className="space-y-1">
                        <p className="font-bold text-neutral-950">
                          {item.product_name}
                        </p>
                        <p className="font-mono text-xs text-neutral-500">
                          Product Code: {item.product_code}
                        </p>
                        <p className="text-xs text-neutral-600">
                          Quantity: <span className="font-semibold">{item.quantity}</span>{" "}
                          × {formatPence(item.configured_unit_price_pence)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-neutral-950">
                          {formatPence(item.line_total_pence)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Snapshot */}
              <div className="rounded-2xl border border-stone-200 bg-stone-50/60 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  {inspectingOrder.payment_state === "refunded"
                    ? "Payment Summary (Refunded via Stripe)"
                    : isCardOrder(inspectingOrder)
                      ? "Payment Summary (Card via Stripe)"
                      : "Payment Summary (Cash on Delivery)"}
                </h3>
                {inspectingOrder.payment_intent_id ? (
                  <p className="mt-1 font-mono text-xs text-neutral-500">
                    Stripe PaymentIntent: {inspectingOrder.payment_intent_id}
                  </p>
                ) : null}
                <dl className="mt-3 space-y-2 text-sm text-neutral-700">
                  <div className="flex justify-between">
                    <dt>Merchandise Subtotal</dt>
                    <dd className="font-medium">
                      {formatPence(inspectingOrder.merchandise_subtotal_pence)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Standard Delivery</dt>
                    <dd className="font-medium text-emerald-700">
                      {inspectingOrder.delivery_charge_pence === 0
                        ? "FREE"
                        : formatPence(inspectingOrder.delivery_charge_pence)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Floor Handling Charge</dt>
                    <dd className="font-medium">
                      {formatPence(inspectingOrder.floor_handling_charge_pence)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between border-t border-stone-300 pt-3 text-base font-bold text-neutral-950">
                    <dt>
                      {inspectingOrder.payment_state === "refunded"
                        ? "Total Refunded (Stripe)"
                        : isCardOrder(inspectingOrder)
                          ? "Total Paid by Card"
                          : "Total COD to Collect on Delivery"}
                    </dt>
                    <dd className="text-lg text-emerald-800">
                      {formatPence(inspectingOrder.order_payment_total_pence)}
                    </dd>
                  </div>

                  {inspectingOrder.assembly_total_pence > 0 ? (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="font-bold">
                        Technician Assembly Charge:{" "}
                        {formatPence(inspectingOrder.assembly_total_pence)}
                      </p>
                      <p className="mt-0.5">
                        Separately payable directly to the technician upon completion.
                        Excluded from the website order payment total above.
                      </p>
                    </div>
                  ) : null}
                </dl>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-stone-200 bg-stone-50 px-6 py-4">
              <span className="font-mono text-xs text-neutral-500">
                ID: {inspectingOrder.id}
              </span>
              <button
                type="button"
                onClick={() => setInspectingOrderId(null)}
                className="rounded-xl bg-neutral-950 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-neutral-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
