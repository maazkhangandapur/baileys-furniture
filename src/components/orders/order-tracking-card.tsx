"use client";

import { useState, type FormEvent } from "react";
import type { PublicTrackingResult } from "@/lib/orders/tracking.server";
import { lookupOrderTrackingAction } from "@/app/track-order/actions";
import type { OrderStatus } from "@/lib/orders/foundation";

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

type StepState = "completed" | "current" | "upcoming";

function getStepStates(status: OrderStatus): Record<string, StepState> {
  switch (status) {
    case "new":
      return {
        received: "current",
        confirmed: "upcoming",
        dispatched: "upcoming",
        outForDelivery: "upcoming",
        delivered: "upcoming",
      };
    case "confirmed":
      return {
        received: "completed",
        confirmed: "current",
        dispatched: "upcoming",
        outForDelivery: "upcoming",
        delivered: "upcoming",
      };
    case "dispatched":
      return {
        received: "completed",
        confirmed: "completed",
        dispatched: "current",
        outForDelivery: "current",
        delivered: "upcoming",
      };
    case "delivered":
      return {
        received: "completed",
        confirmed: "completed",
        dispatched: "completed",
        outForDelivery: "completed",
        delivered: "completed",
      };
    case "cancelled":
      return {
        received: "completed",
        confirmed: "upcoming",
        dispatched: "upcoming",
        outForDelivery: "upcoming",
        delivered: "upcoming",
      };
  }
}

export function OrderTrackingCard({
  initialTracking = null,
  initialReference = "",
  initialPostcode = "",
}: Readonly<{
  initialTracking?: PublicTrackingResult | null;
  initialReference?: string;
  initialPostcode?: string;
}>) {
  const [reference, setReference] = useState(initialReference);
  const [postcode, setPostcode] = useState(initialPostcode);
  const [tracking, setTracking] = useState<PublicTrackingResult | null>(
    initialTracking,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = await lookupOrderTrackingAction(reference, postcode);
    setPending(false);

    if (!result.ok) {
      setError(result.error);
      setTracking(null);
      return;
    }

    setTracking(result.tracking);
  }

  const isRefunded = tracking?.paymentState === "refunded";
  const isCardOrder = Boolean(
    tracking &&
      (tracking.paymentMethod === "card" ||
        tracking.paymentMethod === "online" ||
        tracking.paymentState === "paid" ||
        tracking.paymentState === "refunded"),
  );

  const steps = [
    {
      id: "received",
      title: "Order Placed",
      desc: "Order received and delivery postcode verified.",
      icon: "📋",
    },
    {
      id: "confirmed",
      title: "Confirmed & Prepared",
      desc: "Stock allocated and delivery route scheduled.",
      icon: "📦",
    },
    {
      id: "dispatched",
      title: "Dispatched & On Route",
      desc: "With courier and scheduled for arrival.",
      icon: "🚚",
    },
    {
      id: "delivered",
      title: "Delivered & Complete",
      desc: isCardOrder
        ? "Furniture delivered and signed for."
        : "Furniture delivered and COD payment collected.",
      icon: "🏡",
    },
  ];

  const stepStates = tracking ? getStepStates(tracking.status) : {};

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* Search Input Card */}
      <section
        aria-label="Order Tracking Search"
        className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#9A7B3E]">
            Live Delivery Lookup
          </p>
          <h2 className="mt-1.5 font-serif text-xl font-bold tracking-tight text-[#141F1A] sm:text-2xl">
            Track your delivery
          </h2>
          <p className="mt-1 text-sm text-[#3D3832]">
            Enter your Order Reference and delivery postcode to check live status.
          </p>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tracking-ref"
                className="block text-xs font-bold uppercase tracking-wider text-[#141F1A]"
              >
                Order Reference
              </label>
              <input
                id="tracking-ref"
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value.toUpperCase())}
                placeholder="BF-XXXX-XXXX-XXXX-XXXX"
                className="mt-2 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-4 py-3 font-mono text-sm uppercase text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15"
              />
            </div>

            <div>
              <label
                htmlFor="tracking-postcode"
                className="block text-xs font-bold uppercase tracking-wider text-[#141F1A]"
              >
                Delivery Postcode
              </label>
              <input
                id="tracking-postcode"
                type="text"
                required
                value={postcode}
                onChange={(e) => setPostcode(e.target.value.toUpperCase())}
                placeholder="e.g. SW1A 1AA"
                className="mt-2 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-4 py-3 font-mono text-sm uppercase text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15"
              />
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              ⚠️ {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-[#192721] px-6 py-3.5 text-sm font-semibold text-[#FAF7F2] shadow-xs transition-colors hover:bg-[#243830] disabled:bg-neutral-400"
          >
            {pending ? "Searching Order…" : "Track Order →"}
          </button>
        </form>
      </section>

      {/* Tracking Result View */}
      {tracking ? (
        <section
          aria-label="Order Tracking Status"
          className="space-y-6 animate-in fade-in duration-300"
        >
          {/* Header Card */}
          <div className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#9A7B3E]">
                  Live Order Status
                </p>
                <h3 className="mt-1 font-mono text-2xl font-bold text-[#141F1A]">
                  {tracking.orderReference}
                </h3>
                <p className="mt-1 text-xs text-[#5C5751]">
                  Placed on {formatDate(tracking.createdAt)}
                </p>
              </div>

              <div className="text-right">
                <span
                  className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-bold ${
                    tracking.status === "delivered"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : tracking.status === "dispatched"
                        ? "border-purple-200 bg-purple-50 text-purple-800"
                        : tracking.status === "confirmed"
                          ? "border-blue-200 bg-blue-50 text-blue-800"
                          : tracking.status === "cancelled"
                            ? "border-[#D5CEC2] bg-[#EFEAE0] text-[#3D3832]"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {tracking.status === "new"
                    ? "🟡 Order Placed"
                    : tracking.status === "confirmed"
                      ? "🔵 Confirmed"
                      : tracking.status === "dispatched"
                        ? "🟣 Dispatched & On Route"
                        : tracking.status === "delivered"
                          ? "🟢 Delivered & Paid"
                          : isRefunded
                            ? "✕ Cancelled & Refunded"
                            : "✕ Cancelled"}
                </span>
              </div>
            </div>

            {/* Cancelled Banner */}
            {tracking.status === "cancelled" ? (
              <div className="mt-6 rounded-2xl border border-[#D5CEC2] bg-[#EFEAE0]/60 p-5 text-sm text-[#3D3832]">
                <p className="font-bold text-[#141F1A]">
                  This order has been cancelled.
                </p>
                <p className="mt-1">
                  {isRefunded
                    ? "A full Stripe refund has been issued back to your original payment card."
                    : "If you have questions about this order, please reach out to our customer support team."}
                </p>
              </div>
            ) : (
              /* Visual Stepper */
              <div className="mt-8 border-t border-[#D5CEC2] pt-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {steps.map((step, idx) => {
                    const state = stepStates[step.id] ?? "upcoming";
                    const isDone = state === "completed";
                    const isCurrent = state === "current";

                    return (
                      <div
                        key={step.id}
                        className={`relative flex flex-col rounded-2xl p-4 transition-all ${
                          isCurrent
                            ? "border-2 border-[#192721] bg-[#EFEAE0]/60 shadow-xs"
                            : isDone
                              ? "border border-[#D5CEC2] bg-white"
                              : "border border-dashed border-[#D5CEC2] bg-[#FAF7F2]/70 opacity-65"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-2xl">{step.icon}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              isDone
                                ? "bg-emerald-100 text-emerald-800"
                                : isCurrent
                                  ? "bg-[#192721] text-[#FAF7F2]"
                                  : "bg-[#EFEAE0] text-[#5C5751]"
                            }`}
                          >
                            {isDone
                              ? "Done"
                              : isCurrent
                                ? "Active"
                                : `Step ${idx + 1}`}
                          </span>
                        </div>
                        <h4 className="mt-3 font-serif text-sm font-bold text-[#141F1A]">
                          {step.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-[#3D3832]">
                          {step.desc}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Details & Payment Breakdown */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {/* Delivery Destination */}
            <div className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#9A7B3E]">
                Delivery Details
              </h4>
              <p className="mt-3 font-serif text-base font-bold text-[#141F1A]">
                Hello {tracking.customerFirstName},
              </p>
              <div className="mt-2 space-y-1 text-sm text-[#3D3832]">
                <p>
                  Destination:{" "}
                  <strong className="text-[#141F1A]">
                    {tracking.deliveryTownCity}, {tracking.deliveryPostcode}
                  </strong>
                </p>
                <p className="text-xs text-[#5C5751]">
                  {tracking.deliveryFloorNumber === 0
                    ? "Ground floor delivery"
                    : `Floor ${tracking.deliveryFloorNumber} (${tracking.deliveryHasSuitableWorkingLift ? "Working lift" : "Stairs"})`}
                </p>
              </div>

              <div className="mt-6 border-t border-[#D5CEC2] pt-4">
                <h5 className="text-xs font-bold uppercase tracking-wider text-[#5C5751]">
                  Items ({tracking.items.length})
                </h5>
                <ul className="mt-2 divide-y divide-[#D5CEC2]/60 text-sm">
                  {tracking.items.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex justify-between py-2 text-[#3D3832]"
                    >
                      <span>
                        {item.quantity}× {item.productName}
                      </span>
                      <span className="font-semibold text-[#141F1A]">
                        {formatPence(item.lineTotalPence)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Payment Summary */}
            <div className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#9A7B3E]">
                {isRefunded
                  ? "Card Payment Refunded"
                  : isCardOrder
                    ? "Paid by Card"
                    : "Payment on Delivery (COD)"}
              </h4>
              <p className="mt-1 text-xs text-[#5C5751]">
                {isRefunded
                  ? "Refund processed back to your original payment card."
                  : isCardOrder
                    ? "Payment received online via Stripe. Nothing due to the driver."
                    : "Cash payable directly to your driver upon arrival."}
              </p>

              <div className="mt-4 rounded-2xl border border-[#192721]/20 bg-[#EFEAE0]/70 p-4 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-[#192721]">
                  {isRefunded
                    ? "Total Refunded"
                    : isCardOrder
                      ? "Total Paid"
                      : "Total Cash to Collect"}
                </p>
                <p className="mt-1 font-serif text-3xl font-bold text-[#141F1A]">
                  {formatPence(tracking.orderPaymentTotalPence)}
                </p>
                <p className="mt-1 text-xs font-medium text-[#2B4336]">
                  ✓ Free delivery applied
                </p>
              </div>

              {tracking.assemblyTotalPence > 0 ? (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
                  <p className="font-bold">
                    Technician Assembly: {formatPence(tracking.assemblyTotalPence)}
                  </p>
                  <p className="mt-0.5">
                    Payable directly to the technician after assembly is completed.
                  </p>
                </div>
              ) : null}

              {/* Help & Contact */}
              <div className="mt-6 border-t border-[#D5CEC2] pt-4 text-center text-xs text-[#3D3832]">
                <p>Have questions about your delivery slot?</p>
                <p className="mt-1 font-semibold text-[#141F1A]">
                  Baileys Furniture Support is here to help.
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
