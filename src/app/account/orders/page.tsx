import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { Container } from "@/components/ui/container";
import {
  formatPence,
  getCustomerOrdersWithStatus,
} from "@/lib/orders/customer-orders.server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Order History | Baileys Furniture",
  description: "View and track your handcrafted Baileys Furniture purchases.",
  robots: { index: false, follow: false },
};

export const instant = false;

export default async function AccountOrdersPage() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login/?next=/account/orders/");
  }

  const { orders, error: ordersError } = await getCustomerOrdersWithStatus({
    userId: user.id,
    email: user.email,
  });

  return (
    <main className="min-h-[85vh] bg-[#FAF7F2]">
      {/* British Heritage Green Page Header Band */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-8 text-[#FAF7F2] sm:py-10">
        <Container>
          <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Link
                href="/account/"
                className="mb-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF63] transition hover:text-white"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                <span>Back to Account Overview</span>
              </Link>
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Your Order History
              </h1>
              <p className="mt-1.5 text-sm text-[#DCD6CA]">
                All bespoke furniture builds linked to your account
                {user.email ? (
                  <>
                    {" "}
                    (<span className="font-semibold text-white">{user.email}</span>)
                  </>
                ) : null}
              </p>
            </div>

            <Link
              href="/track-order/"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#C8A45D]/40 bg-[#21332B] px-4 py-2 text-xs font-semibold text-[#FAF7F2] transition hover:border-[#D4AF63] hover:bg-[#FAF7F2] hover:text-[#141F1A]"
            >
              <svg className="h-4 w-4 text-[#D4AF63]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2" />
              </svg>
              <span>Track with Ref &amp; Postcode</span>
            </Link>
          </div>
        </Container>
      </header>

      <section className="py-8 sm:py-12">
        <Container>
          <div className="mx-auto max-w-4xl space-y-6">
            {/* Orders List / Error / Empty State */}
            {ordersError ? (
              <div
                role="alert"
                className="rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm sm:p-10"
              >
                <h2 className="font-serif text-xl font-bold text-[#141F1A]">
                  Unable to Load Order History
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-red-800">
                  {ordersError}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/account/orders/"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#192721] px-5 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#243830]"
                  >
                    Try Again
                  </Link>
                  <Link
                    href="/track-order/"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-5 text-sm font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0]"
                  >
                    Track by Reference &amp; Postcode
                  </Link>
                </div>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-3xl border border-[#D5CEC2] bg-white p-8 text-center shadow-sm sm:p-12">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#D5CEC2] bg-[#EFEAE0] text-[#9A7B3E]">
                  <svg
                    className="h-8 w-8"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                    />
                  </svg>
                </div>
                <h2 className="font-serif text-2xl font-bold text-[#141F1A]">
                  No Handcrafted Orders Yet
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#3D3832]">
                  You have not placed any orders linked to this account yet. If you completed a purchase as a guest with a different email, you can track it live using your order reference.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <Link
                    href="/beds/"
                    className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#192721] px-6 text-sm font-semibold text-[#FAF7F2] shadow-sm transition hover:bg-[#243830]"
                  >
                    Explore Handcrafted Beds
                  </Link>
                  <Link
                    href="/track-order/"
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-6 text-sm font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0]"
                  >
                    Track a Guest Order
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="overflow-hidden rounded-3xl border border-[#D5CEC2] bg-white shadow-sm transition hover:border-[#192721]"
                  >
                    {/* Order Top Bar */}
                    <div className="flex flex-col gap-3 border-b border-[#D5CEC2] bg-[#EFEAE0]/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded-lg border border-[#D5CEC2] bg-white px-2.5 py-1 font-mono text-xs font-bold text-[#141F1A]">
                            {order.orderReference}
                          </span>
                          <span className="text-xs text-[#3D3832]">
                            Placed on {order.formattedDate}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {/* Status Pill */}
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-semibold ${
                              order.status === "delivered"
                                ? "border border-emerald-300 bg-emerald-100 text-emerald-900"
                                : order.status === "cancelled"
                                ? "border border-red-300 bg-red-100 text-red-900"
                                : "bg-[#192721] text-[#FAF7F2]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                order.status === "delivered"
                                  ? "bg-emerald-600"
                                  : order.status === "cancelled"
                                  ? "bg-red-600"
                                  : "bg-[#D4AF63] animate-pulse"
                              }`}
                            />
                            {order.statusLabel}
                          </span>

                          {/* Payment Pill */}
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              order.paymentBadge.isCod
                                ? "border border-amber-200 bg-amber-50 text-amber-900"
                                : "border border-emerald-200 bg-emerald-50 text-emerald-900"
                            }`}
                          >
                            {order.paymentBadge.label}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-start sm:items-end">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#9A7B3E]">
                          Total Amount
                        </span>
                        <span className="font-serif text-2xl font-bold text-[#141F1A]">
                          {formatPence(order.orderPaymentTotalPence)}
                        </span>
                      </div>
                    </div>

                    {/* Order Body: Items & Configurations */}
                    <div className="space-y-4 p-5 sm:p-6">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#5C5751]">
                        Purchased Items ({order.items.length})
                      </p>
                      <div className="divide-y divide-[#D5CEC2]/70">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-[#141F1A] sm:text-base">
                                  {item.productName}
                                </span>
                                <span className="rounded-md border border-[#D5CEC2] bg-[#FAF7F2] px-2 py-0.5 text-xs font-medium text-[#3D3832]">
                                  Qty: {item.quantity}
                                </span>
                              </div>

                              {/* Configuration Badges */}
                              {item.configurations.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {item.configurations.map((cfg) => (
                                    <span
                                      key={cfg.id}
                                      className="rounded-md border border-[#D5CEC2] bg-[#FAF7F2] px-2.5 py-0.5 text-xs text-[#3D3832]"
                                    >
                                      <span className="font-medium text-[#141F1A]">{cfg.groupLabel}:</span>{" "}
                                      {cfg.valueLabel}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="shrink-0 text-sm font-semibold text-[#141F1A] sm:text-right">
                              {formatPence(item.lineTotalPence)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Delivery & Action Footer */}
                    <div className="flex flex-col gap-4 border-t border-[#D5CEC2] bg-[#FAF7F2] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                      <div className="text-xs text-[#3D3832]">
                        <p className="font-semibold text-[#141F1A]">Delivery Address</p>
                        <p className="mt-0.5">{order.formattedDeliveryAddress}</p>
                        {order.assemblyTotalPence > 0 && (
                          <p className="mt-1 font-medium text-[#9A7B3E]">
                            Includes Technician Assembly ({formatPence(order.assemblyTotalPence)})
                          </p>
                        )}
                      </div>

                      <Link
                        href={`/track-order/?ref=${order.orderReference}&postcode=${encodeURIComponent(
                          order.deliveryPostcode,
                        )}`}
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#192721] px-5 text-xs font-semibold text-[#FAF7F2] shadow-xs transition hover:bg-[#243830]"
                      >
                        <svg className="h-3.5 w-3.5 text-[#D4AF63]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2" />
                        </svg>
                        <span>Track Delivery</span>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Container>
      </section>
    </main>
  );
}
