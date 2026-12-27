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
        outForDelivery: "upcoming",
        delivered: "upcoming",
      };
    case "confirmed":
      return {
        received: "completed",
        confirmed: "current",
        outForDelivery: "upcoming",
        delivered: "upcoming",
      };
    case "delivered":
      return {
        received: "completed",
        confirmed: "completed",
        outForDelivery: "completed",
        delivered: "completed",
      };
    case "cancelled":
      return {
        received: "completed",
        confirmed: "upcoming",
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
      id: "delivered",
      title: "Delivered & Complete",
      desc: "Furniture delivered and COD payment collected.",
      icon: "🏡",
    },
  ];

  const stepStates = tracking ? getStepStates(tracking.status) : {};

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* Search Input Card */}
      <section
        aria-label="Order Tracking Search"
        className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="mb-6">
          <h2 className="text-xl font-bold tracking-tight text-neutral-950 sm:text-2xl">
            Track your delivery
          </h2>
          <p className="mt-1 text-sm text-neutral-600">
            Enter your Order Reference and delivery postcode to check live status.
          </p>
        </div>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tracking-ref"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-700"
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
                className="mt-2 w-full rounded-xl border border-stone-300 bg-[#faf9f6] px-4 py-3 font-mono text-sm uppercase text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-hidden"
              />
            </div>

            <div>
              <label
                htmlFor="tracking-postcode"
                className="block text-xs font-bold uppercase tracking-wider text-neutral-700"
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
                className="mt-2 w-full rounded-xl border border-stone-300 bg-[#faf9f6] px-4 py-3 font-mono text-sm uppercase text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white focus:outline-hidden"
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
            className="w-full rounded-xl bg-neutral-950 px-6 py-3.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-neutral-800 disabled:bg-neutral-400"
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
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Live Order Status
                </p>
                <h3 className="mt-1 font-mono text-2xl font-bold text-neutral-950">
                  {tracking.orderReference}
                </h3>
                <p className="mt-1 text-xs text-neutral-500">
                  Placed on {formatDate(tracking.createdAt)}
                </p>
              </div>

              <div className="text-right">
                <span
                  className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-bold ${
                    tracking.status === "delivered"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : tracking.status === "confirmed"
                        ? "border-blue-200 bg-blue-50 text-blue-800"
                        : tracking.status === "cancelled"
                          ? "border-stone-200 bg-stone-100 text-stone-700"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {tracking.status === "new"
                    ? "🟡 Order Placed"
                    : tracking.status === "confirmed"
                      ? "🔵 Confirmed"
                      : tracking.status === "delivered"
                        ? "🟢 Delivered & Paid"
                        : "✕ Cancelled"}
                </span>
              </div>
            </div>

            {/* Cancelled Banner */}
            {tracking.status === "cancelled" ? (
              <div className="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-5 text-sm text-neutral-700">
                <p className="font-bold text-neutral-950">
                  This order has been cancelled.
                </p>
                <p className="mt-1">
                  If you have questions about this order, please reach out to
                  our customer support team.
                </p>
              </div>
            ) : (
              /* Visual Stepper */
              <div className="mt-8 border-t border-stone-200 pt-8">
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                  {steps.map((step, idx) => {
                    const state = stepStates[step.id] ?? "upcoming";
                    const isDone = state === "completed";
                    const isCurrent = state === "current";

                    return (
                      <div
                        key={step.id}
                        className={`relative flex flex-col rounded-2xl p-4 transition-all ${
                          isCurrent
                            ? "border-2 border-neutral-950 bg-[#faf9f6] shadow-xs"
                            : isDone
                              ? "border border-stone-200 bg-white"
                              : "border border-dashed border-stone-200 bg-stone-50/50 opacity-60"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-2xl">{step.icon}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              isDone
                                ? "bg-emerald-100 text-emerald-800"
                                : isCurrent
                                  ? "bg-neutral-950 text-white"
                                  : "bg-stone-200 text-neutral-500"
                            }`}
                          >
                            {isDone
                              ? "Done"
                              : isCurrent
                                ? "Active"
                                : `Step ${idx + 1}`}
                          </span>
                        </div>
                        <h4 className="mt-3 text-sm font-bold text-neutral-950">
                          {step.title}
                        </h4>
                        <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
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
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Delivery Details
              </h4>
              <p className="mt-3 text-base font-bold text-neutral-950">
                Hello {tracking.customerFirstName},
              </p>
              <div className="mt-2 space-y-1 text-sm text-neutral-700">
                <p>
                  Destination:{" "}
                  <strong className="text-neutral-900">
                    {tracking.deliveryTownCity}, {tracking.deliveryPostcode}
                  </strong>
                </p>
                <p className="text-xs text-neutral-500">
                  {tracking.deliveryFloorNumber === 0
                    ? "Ground floor delivery"
                    : `Floor ${tracking.deliveryFloorNumber} (${tracking.deliveryHasSuitableWorkingLift ? "Working lift" : "Stairs"})`}
                </p>
              </div>

              <div className="mt-6 border-t border-stone-200 pt-4">
                <h5 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Items ({tracking.items.length})
                </h5>
                <ul className="mt-2 divide-y divide-stone-100 text-sm">
                  {tracking.items.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex justify-between py-2 text-neutral-800"
                    >
                      <span>
                        {item.quantity}× {item.productName}
                      </span>
                      <span className="font-semibold text-neutral-950">
                        {formatPence(item.lineTotalPence)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Payment Summary */}
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
              <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Payment on Delivery (COD)
              </h4>
              <p className="mt-1 text-xs text-neutral-500">
                Cash payable directly to your driver upon arrival.
              </p>

              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  Total Cash to Collect
                </p>
                <p className="mt-1 text-3xl font-extrabold text-emerald-900">
                  {formatPence(tracking.orderPaymentTotalPence)}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  ✓ Free delivery applied
                </p>
              </div>

              {tracking.assemblyTotalPence > 0 ? (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-900">
                  <p className="font-bold">
                    Technician Assembly: {formatPence(tracking.assemblyTotalPence)}
                  </p>
                  <p className="mt-0.5">
                    Payable directly to the technician after assembly is completed.
                  </p>
                </div>
              ) : null}

              {/* Help & Contact */}
              <div className="mt-6 border-t border-stone-200 pt-4 text-center text-xs text-neutral-600">
                <p>Have questions about your delivery slot?</p>
                <p className="mt-1 font-semibold text-neutral-900">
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
