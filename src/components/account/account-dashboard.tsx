"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { updateCustomerDeliveryAddress } from "@/app/account/actions";
import { Container } from "@/components/ui/container";
import { useBasket } from "@/components/basket/basket-provider";
import { useWishlist } from "@/components/wishlist/wishlist-provider";
import { createClient } from "@/lib/supabase/client";
import {
  formatPence,
  type CustomerDashboardStats,
  type CustomerOrder,
} from "@/lib/orders/customer-orders-shared";

export interface CustomerSavedAddress {
  addressLine1: string;
  addressLine2: string | null;
  townCity: string;
  postcode: string;
}

interface AccountDashboardProps {
  user: {
    id: string;
    email?: string;
    firstName: string;
    lastName: string;
    phone?: string | null;
  };
  stats: CustomerDashboardStats;
  recentOrder: CustomerOrder | null;
  savedAddress?: CustomerSavedAddress | null;
  ordersError?: string | null;
}

export function AccountDashboard({
  user,
  stats,
  recentOrder,
  savedAddress,
  ordersError = null,
}: AccountDashboardProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);

  const effectiveAddress: CustomerSavedAddress | null =
    savedAddress ??
    (recentOrder
      ? {
          addressLine1: recentOrder.deliveryAddressLine1,
          addressLine2: recentOrder.deliveryAddressLine2,
          townCity: recentOrder.deliveryTownCity,
          postcode: recentOrder.deliveryPostcode,
        }
      : null);

  const hasSavedAddress = Boolean(
    effectiveAddress &&
      (effectiveAddress.addressLine1.trim() || effectiveAddress.postcode.trim()),
  );

  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState(user.phone ?? "");
  const [addressLine1Input, setAddressLine1Input] = useState(
    effectiveAddress?.addressLine1 ?? "",
  );
  const [addressLine2Input, setAddressLine2Input] = useState(
    effectiveAddress?.addressLine2 ?? "",
  );
  const [townCityInput, setTownCityInput] = useState(
    effectiveAddress?.townCity ?? "",
  );
  const [postcodeInput, setPostcodeInput] = useState(
    effectiveAddress?.postcode ?? "",
  );
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressSuccess, setAddressSuccess] = useState<string | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!addressModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !savingAddress) {
        setAddressModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [addressModalOpen, savingAddress]);

  function openAddressModal() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPhoneInput(user.phone ?? "");
    setAddressLine1Input(effectiveAddress?.addressLine1 ?? "");
    setAddressLine2Input(effectiveAddress?.addressLine2 ?? "");
    setTownCityInput(effectiveAddress?.townCity ?? "");
    setPostcodeInput(effectiveAddress?.postcode ?? "");
    setAddressError(null);
    setAddressSuccess(null);
    setAddressModalOpen(true);
  }

  function closeAddressModal() {
    if (savingAddress) return;
    setAddressModalOpen(false);
  }

  async function handleSaveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingAddress) return;

    setAddressError(null);
    setAddressSuccess(null);
    setSavingAddress(true);

    try {
      const result = await updateCustomerDeliveryAddress({
        phone: phoneInput,
        addressLine1: addressLine1Input,
        addressLine2: addressLine2Input,
        townCity: townCityInput,
        postcode: postcodeInput,
      });

      if (!result.ok) {
        setAddressError(result.error);
        setSavingAddress(false);
        return;
      }

      setAddressSuccess("Delivery details saved to your account.");
      setSavingAddress(false);
      router.refresh();
      closeTimerRef.current = window.setTimeout(() => {
        setAddressModalOpen(false);
      }, 450);
    } catch {
      setAddressError(
        "Unable to save your delivery details right now. Please try again.",
      );
      setSavingAddress(false);
    }
  }
  const { hydrated, itemCount } = useBasket();
  const cartCount = hydrated ? itemCount : 0;
  const {
    items: wishlistItems,
    itemCount: rawWishlistCount,
    hydrated: wishlistHydrated,
    removeItem: removeWishlistItem,
    clear: clearWishlist,
  } = useWishlist();
  const wishlistCount = wishlistHydrated ? rawWishlistCount : 0;

  const emailPrefix = user.email ? user.email.split("@")[0].toLowerCase() : "";
  const rawFirstName = user.firstName?.trim() || "";
  const hasDigits = /\d/.test(rawFirstName);
  const matchesEmailPrefix =
    emailPrefix.length > 0 && rawFirstName.toLowerCase() === emailPrefix;
  const isGeneric =
    !rawFirstName ||
    rawFirstName.toLowerCase() === "customer" ||
    matchesEmailPrefix ||
    hasDigits;

  const greetingHeadline = isGeneric
    ? "Welcome to your Account"
    : `Welcome back, ${rawFirstName}`;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } finally {
      setSigningOut(false);
    }
  }

  const STAGES = [
    { step: 1, label: "Confirmed" },
    { step: 2, label: "In Workshop" },
    { step: 3, label: "Dispatched" },
    { step: 4, label: "Delivered" },
  ] as const;

  return (
    <div>
      {/* 1. British Heritage Green Customer Welcome Banner */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-8 text-[#FAF7F2] sm:py-10">
        <Container>
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
                Customer Portal
              </p>
              <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                {greetingHeadline}
              </h1>
              {user.email ? (
                <p className="mt-1.5 text-xs sm:text-sm text-[#DCD6CA]">
                  {user.email}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex items-center justify-center rounded-full border border-[#C8A45D]/40 bg-[#21332B] px-4 py-2 text-xs font-semibold text-[#FAF7F2] transition hover:border-[#D4AF63] hover:bg-[#FAF7F2] hover:text-[#141F1A] disabled:opacity-50"
            >
              {signingOut ? "Signing out…" : "Sign Out"}
            </button>
          </div>
        </Container>
      </header>

      <section className="py-8 sm:py-10">
        <Container>
          <div className="space-y-8">
            {ordersError ? (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm text-red-900"
              >
                {ordersError}
              </div>
            ) : null}

            {/* 2. Compact Horizontal Shopping Activity Metric Strip */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {/* Card 1: My Orders */}
              <Link
                href="/account/orders/"
                className="group flex cursor-pointer items-center justify-between rounded-2xl border border-[#D5CEC2] bg-white p-4 shadow-sm transition-all hover:border-[#192721] hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="shrink-0 rounded-xl border border-[#D5CEC2] bg-[#EFEAE0] p-2.5 text-[#9A7B3E]">
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5C5751]">
                      Orders
                    </p>
                    <p className="font-serif text-base font-bold text-[#141F1A]">
                      {stats.totalOrders} Placed
                    </p>
                  </div>
                </div>
                <svg
                  className="ml-2 h-4 w-4 shrink-0 text-[#9A7B3E] opacity-0 transition-opacity group-hover:opacity-100"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </Link>

              {/* Card 2: Saved Wishlist */}
              <button
                type="button"
                onClick={() => setWishlistOpen(true)}
                className="group flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#D5CEC2] bg-white p-4 text-left shadow-sm transition-all hover:border-[#192721] hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="shrink-0 rounded-xl border border-[#D5CEC2] bg-[#EFEAE0] p-2.5 text-[#9A7B3E]">
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5C5751]">
                      Wishlist
                    </p>
                    <p className="font-serif text-base font-bold text-[#141F1A]">
                      {wishlistCount} Saved
                    </p>
                  </div>
                </div>
                <svg
                  className="ml-2 h-4 w-4 shrink-0 text-[#9A7B3E] opacity-0 transition-opacity group-hover:opacity-100"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>

              {/* Card 3: Shopping Bag */}
              <Link
                href="/basket/"
                className="group flex cursor-pointer items-center justify-between rounded-2xl border border-[#D5CEC2] bg-white p-4 shadow-sm transition-all hover:border-[#192721] hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="shrink-0 rounded-xl border border-[#D5CEC2] bg-[#EFEAE0] p-2.5 text-[#9A7B3E]">
                    <svg
                      className="h-5 w-5"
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
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5C5751]">
                      Shopping Bag
                    </p>
                    <p className="font-serif text-base font-bold text-[#141F1A]">
                      {cartCount} Items
                    </p>
                  </div>
                </div>
                <svg
                  className="ml-2 h-4 w-4 shrink-0 text-[#9A7B3E] opacity-0 transition-opacity group-hover:opacity-100"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </Link>

              {/* Card 4: Saved Address */}
              <div className="group flex cursor-default items-center justify-between rounded-2xl border border-[#D5CEC2] bg-white p-4 shadow-sm transition-all hover:border-[#9A7B3E]">
                <div className="flex items-center gap-3">
                  <div className="shrink-0 rounded-xl border border-[#D5CEC2] bg-[#EFEAE0] p-2.5 text-[#9A7B3E]">
                    <svg
                      className="h-5 w-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5C5751]">
                      Saved Address
                    </p>
                    <p className="font-serif text-base font-bold text-[#141F1A]">
                      {hasSavedAddress ? "1 on file" : "No address saved"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Modern 2-Column Grid Layout */}
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              {/* Left Column (lg:col-span-8): Active Order Spotlight */}
              <div className="lg:col-span-8">
                {recentOrder ? (
                  <div className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm sm:p-8">
                    {/* Order Header */}
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D5CEC2] pb-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-[#141F1A]">
                            {recentOrder.orderReference}
                          </span>
                          <span className="text-xs text-[#5C5751]">•</span>
                          <span className="text-xs text-[#3D3832]">
                            Placed {recentOrder.formattedDate}
                          </span>
                        </div>
                        <p className="mt-1 font-serif text-lg font-semibold text-[#141F1A]">
                          {recentOrder.items[0]?.productName ?? "Bespoke Furniture Order"}
                          {recentOrder.items.length > 1 && (
                            <span className="ml-2 text-sm font-normal text-[#5C5751]">
                              (+{recentOrder.items.length - 1} more item{recentOrder.items.length > 2 ? "s" : ""})
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                            recentOrder.paymentState === "refunded"
                              ? "border border-stone-200 bg-stone-100 text-stone-800"
                              : recentOrder.paymentBadge.isCod
                                ? "border border-amber-200 bg-amber-50 text-amber-900"
                                : "border border-emerald-200 bg-emerald-50 text-emerald-900"
                          }`}
                        >
                          {recentOrder.paymentState === "refunded"
                            ? "Refunded"
                            : recentOrder.paymentBadge.isCod
                              ? "Cash on Delivery"
                              : "Paid by Card"}
                        </span>
                        <span className="font-serif text-lg font-bold text-[#141F1A]">
                          {formatPence(recentOrder.orderPaymentTotalPence)}
                        </span>
                      </div>
                    </div>

                    {/* Horizontal Stepper Bar */}
                    <div className="my-8">
                      <div className="relative">
                        {/* Track line behind checkpoints */}
                        <div
                          className="absolute left-[12.5%] right-[12.5%] top-3.5 h-0.5 -translate-y-1/2 bg-[#D5CEC2]"
                          aria-hidden="true"
                        />
                        {/* Active progress fill */}
                        <div
                          className="absolute left-[12.5%] top-3.5 h-0.5 -translate-y-1/2 bg-[#9A7B3E] transition-all duration-500"
                          style={{
                            width: `${((Math.max(1, Math.min(4, recentOrder.statusStep)) - 1) / 3) * 75}%`,
                          }}
                          aria-hidden="true"
                        />

                        {/* 4 Checkpoint Steps */}
                        <div className="relative grid grid-cols-4 text-center">
                          {STAGES.map((stage) => {
                            const isCompleted = recentOrder.statusStep > stage.step;
                            const isCurrent = recentOrder.statusStep === stage.step;
                            const isDoneOrCurrent = isCompleted || isCurrent;

                            return (
                              <div key={stage.step} className="flex flex-col items-center">
                                <div
                                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all ${
                                    isCurrent
                                      ? "scale-105 bg-[#9A7B3E] text-white ring-4 ring-[#C8A45D]/25"
                                      : isCompleted
                                      ? "bg-[#192721] text-white"
                                      : "bg-[#EFEAE0] text-[#5C5751]"
                                  }`}
                                >
                                  {isCompleted ? (
                                    <svg
                                      className="h-3.5 w-3.5"
                                      fill="none"
                                      viewBox="0 0 24 24"
                                      stroke="currentColor"
                                      strokeWidth={2.5}
                                    >
                                      <path
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        d="M5 13l4 4L19 7"
                                      />
                                    </svg>
                                  ) : (
                                    stage.step
                                  )}
                                </div>
                                <span
                                  className={`mt-2 text-xs transition-colors ${
                                    isDoneOrCurrent
                                      ? "font-semibold text-[#141F1A]"
                                      : "font-normal text-[#5C5751]"
                                  }`}
                                >
                                  {stage.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Item Summary */}
                    <div className="rounded-2xl border border-[#D5CEC2] bg-[#FAF7F2] p-4 sm:p-5">
                      <div className="space-y-3">
                        {recentOrder.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col justify-between gap-2 border-b border-[#D5CEC2]/70 pb-3 last:border-b-0 last:pb-0 sm:flex-row sm:items-center"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-[#141F1A]">
                                  {item.productName}
                                </span>
                                <span className="rounded-md border border-[#D5CEC2] bg-white px-1.5 py-0.5 text-xs text-[#3D3832]">
                                  × {item.quantity}
                                </span>
                              </div>
                              {item.configurations.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                  {item.configurations.map((cfg) => (
                                    <span
                                      key={cfg.id}
                                      className="rounded-full border border-[#D5CEC2] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#3D3832]"
                                    >
                                      {cfg.valueLabel}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                            <span className="shrink-0 text-sm font-semibold text-[#141F1A] sm:text-right">
                              {formatPence(item.lineTotalPence)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Actions Footer */}
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#D5CEC2] pt-6">
                      <Link
                        href={`/track-order/?ref=${recentOrder.orderReference}&postcode=${encodeURIComponent(
                          recentOrder.deliveryPostcode,
                        )}`}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#192721] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] shadow-xs transition hover:bg-[#243830]"
                      >
                        <span>Track Delivery</span>
                        <svg
                          className="h-4 w-4 text-[#D4AF63]"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M14 5l7 7m0 0l-7 7m7-7H3"
                          />
                        </svg>
                      </Link>

                      <Link
                        href="/account/orders/"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#192721] transition hover:text-[#9A7B3E]"
                      >
                        <span>View All Past Orders ({stats.totalOrders})</span>
                        <svg
                          className="h-3.5 w-3.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-3xl border border-[#D5CEC2] bg-white p-8 text-center shadow-sm">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#D5CEC2] bg-[#EFEAE0] text-[#9A7B3E]">
                      <svg
                        className="h-6 w-6"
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
                    <h2 className="font-serif text-xl font-bold text-[#141F1A]">
                      No Orders Placed Yet
                    </h2>
                    <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-[#3D3832]">
                      When you order bespoke beds, mattresses, or dining sets, live workshop progress and 2-man room of choice delivery tracking will appear here.
                    </p>
                    <div className="mt-5">
                      <Link
                        href="/beds/"
                        className="inline-flex items-center justify-center rounded-full bg-[#192721] px-5 py-2.5 text-xs font-semibold text-[#FAF7F2] shadow-xs transition hover:bg-[#243830]"
                      >
                        Explore Handcrafted Beds
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column (lg:col-span-4): Account Details & Support */}
              <div className="space-y-4 lg:col-span-4">
                {/* Card 1: Default Delivery Address */}
                <div className="rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-sm">
                  <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-[#D5CEC2] pb-3">
                    <h2 className="font-serif text-base font-bold text-[#141F1A]">
                      Default Delivery Address
                    </h2>
                    <button
                      type="button"
                      onClick={openAddressModal}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D5CEC2] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#192721] transition hover:border-[#9A7B3E] hover:bg-[#EFEAE0]"
                    >
                      {hasSavedAddress ? "Edit Address" : "Add Delivery Address"}
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    {hasSavedAddress && effectiveAddress ? (
                      <>
                        {effectiveAddress.postcode ? (
                          <div>
                            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#5C5751]">
                              Postcode
                            </span>
                            <span className="mt-0.5 block font-mono text-sm font-bold text-[#141F1A]">
                              {effectiveAddress.postcode}
                            </span>
                          </div>
                        ) : null}

                        <div>
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#5C5751]">
                            Address
                          </span>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#3D3832]">
                            {effectiveAddress.addressLine1}
                            {effectiveAddress.addressLine2 && `, ${effectiveAddress.addressLine2}`}
                            {effectiveAddress.townCity ? (
                              <>
                                <br />
                                {effectiveAddress.townCity}
                              </>
                            ) : null}
                          </p>
                        </div>
                      </>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[#D5CEC2] bg-[#FAF7F2] p-3.5">
                        <p className="font-medium text-[#141F1A]">No address saved</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#3D3832]">
                          Save your UK delivery address to auto-fill future orders seamlessly.
                        </p>
                      </div>
                    )}

                    <div>
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#5C5751]">
                        Registered Phone
                      </span>
                      {user.phone ? (
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="block text-xs font-medium text-[#141F1A]">
                            {user.phone}
                          </span>
                          <button
                            type="button"
                            onClick={openAddressModal}
                            className="text-[11px] font-semibold text-[#9A7B3E] hover:text-[#192721] hover:underline"
                          >
                            Update
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={openAddressModal}
                          className="mt-0.5 block cursor-pointer text-left text-xs font-medium text-[#9A7B3E] hover:text-[#192721] hover:underline"
                        >
                          + Add mobile for dispatch SMS
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card 2: Concierge / Help */}
                <div className="rounded-2xl border border-[#D5CEC2] bg-white p-4 shadow-sm">
                  <div className="mb-2.5 flex items-center justify-between border-b border-[#D5CEC2] pb-2.5">
                    <h2 className="font-serif text-base font-bold text-[#141F1A]">
                      Customer Concierge
                    </h2>
                    <svg
                      className="h-4 w-4 text-[#9A7B3E]"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                      />
                    </svg>
                  </div>

                  <div className="space-y-2.5 text-xs leading-relaxed text-[#3D3832]">
                    <p>
                      Need to reschedule delivery, update access notes, or discuss bespoke specifications? Our Yorkshire delivery support team is on hand to help.
                    </p>

                    <div className="space-y-1 rounded-xl border border-[#D5CEC2] bg-[#EFEAE0]/60 p-3 text-xs">
                      <p className="font-semibold text-[#141F1A]">Delivery Support Hours</p>
                      <p className="text-[#3D3832]">Monday – Friday: 9:00am – 6:00pm</p>
                      <p className="text-[#3D3832]">Saturday: 10:00am – 4:00pm</p>
                      <p className="text-[#5C5751]">Sunday &amp; Bank Holidays: Closed</p>
                    </div>

                    <div className="pt-0.5">
                      <a
                        href="mailto:support@baileysfurniture.co.uk"
                        className="inline-flex items-center gap-1.5 font-semibold text-[#192721] transition hover:text-[#9A7B3E]"
                      >
                        <span>support@baileysfurniture.co.uk</span>
                        <svg
                          className="h-3 w-3"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M14 5l7 7m0 0l-7 7m7-7H3"
                          />
                        </svg>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>



      {/* Wishlist Dialog */}
      {wishlistOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Saved Wishlist"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setWishlistOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#D5CEC2] pb-3">
              <div className="flex items-center gap-2">
                <svg className="h-5 w-5 text-[#9A7B3E]" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                    clipRule="evenodd"
                  />
                </svg>
                <h3 className="font-serif text-lg font-bold text-[#141F1A]">Saved Wishlist</h3>
                {wishlistCount > 0 ? (
                  <span className="rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-2.5 py-0.5 text-xs font-bold text-[#141F1A]">
                    {wishlistCount}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setWishlistOpen(false)}
                className="rounded-lg p-1 text-[#5C5751] transition hover:bg-[#EFEAE0] hover:text-[#141F1A]"
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            {wishlistItems.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm leading-relaxed text-[#3D3832]">
                  Your saved favourites are stored here. Browse our bespoke British handcrafted collections to add pieces to your wishlist.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <Link
                    href="/beds/"
                    onClick={() => setWishlistOpen(false)}
                    className="inline-flex items-center justify-center rounded-full bg-[#192721] px-5 py-2 text-xs font-semibold text-[#FAF7F2] shadow-xs transition hover:bg-[#243830]"
                  >
                    Explore Beds
                  </Link>
                  <button
                    type="button"
                    onClick={() => setWishlistOpen(false)}
                    className="inline-flex items-center justify-center rounded-full border border-[#D5CEC2] bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0]"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <div className="pt-4">
                <ul className="max-h-80 space-y-1 divide-y divide-[#D5CEC2]/70 overflow-y-auto pr-1">
                  {wishlistItems.map((item) => (
                    <li
                      key={item.slug}
                      className="group flex items-center justify-between gap-4 py-3 first:pt-1 last:pb-1"
                    >
                      <Link
                        href={`/products/${item.slug}/`}
                        onClick={() => setWishlistOpen(false)}
                        className="min-w-0 flex-1"
                      >
                        <p className="truncate text-sm font-semibold text-[#141F1A] transition-colors group-hover:text-[#9A7B3E]">
                          {item.name}
                        </p>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="text-xs font-bold text-[#9A7B3E]">
                            {formatPence(item.price)}
                          </span>
                          {item.section ? (
                            <span className="text-[10px] uppercase tracking-wider text-[#5C5751]">
                              • {item.section}
                            </span>
                          ) : null}
                        </div>
                      </Link>
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          href={`/products/${item.slug}/`}
                          onClick={() => setWishlistOpen(false)}
                          className="rounded-full border border-[#D5CEC2] bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#141F1A] transition hover:border-[#192721] hover:bg-[#192721] hover:text-[#FAF7F2]"
                        >
                          View
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeWishlistItem(item.slug)}
                          aria-label={`Remove ${item.name} from wishlist`}
                          title={`Remove ${item.name} from wishlist`}
                          className="rounded-lg p-1.5 text-[#5C5751] transition-colors hover:bg-red-50 hover:text-red-700"
                        >
                          <svg
                            className="h-4 w-4"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex items-center justify-between border-t border-[#D5CEC2] pt-4">
                  <button
                    type="button"
                    onClick={() => clearWishlist()}
                    className="text-xs font-medium text-[#5C5751] transition-colors hover:text-red-700"
                  >
                    Clear All
                  </button>
                  <div className="flex items-center gap-2">
                    <Link
                      href="/beds/"
                      onClick={() => setWishlistOpen(false)}
                      className="inline-flex items-center justify-center rounded-full bg-[#192721] px-4 py-2 text-xs font-semibold text-[#FAF7F2] shadow-xs transition hover:bg-[#243830]"
                    >
                      Explore Catalogue
                    </Link>
                    <button
                      type="button"
                      onClick={() => setWishlistOpen(false)}
                      className="inline-flex items-center justify-center rounded-full border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0]"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delivery Address & Contact Dialog */}
      {addressModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delivery-address-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={closeAddressModal}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-2xl animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#D5CEC2] pb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D5CEC2] bg-[#EFEAE0] text-[#9A7B3E]">
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.8}
                      d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                </span>
                <div>
                  <h3
                    id="delivery-address-modal-title"
                    className="font-serif text-lg font-bold text-[#141F1A]"
                  >
                    Delivery Address &amp; Contact
                  </h3>
                  <p className="text-[11px] text-[#5C5751]">
                    Saved for dispatch updates and one-step checkout autofill
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAddressModal}
                disabled={savingAddress}
                className="rounded-lg p-1.5 text-[#5C5751] transition hover:bg-[#EFEAE0] hover:text-[#141F1A] disabled:opacity-50"
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="mt-5 space-y-4">
              {addressError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50/90 p-3 text-xs font-medium leading-relaxed text-red-800"
                >
                  {addressError}
                </div>
              ) : null}

              {addressSuccess ? (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs font-medium text-emerald-900"
                >
                  {addressSuccess}
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="account-phone"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#141F1A]"
                >
                  UK Mobile{" "}
                  <span className="font-normal lowercase text-[#5C5751]">
                    (optional, for dispatch SMS)
                  </span>
                </label>
                <input
                  id="account-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  disabled={savingAddress}
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="e.g. 07123 456789"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="account-address-line-1"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#141F1A]"
                >
                  Address Line 1
                </label>
                <input
                  id="account-address-line-1"
                  name="addressLine1"
                  type="text"
                  autoComplete="address-line1"
                  required
                  disabled={savingAddress}
                  value={addressLine1Input}
                  onChange={(e) => setAddressLine1Input(e.target.value)}
                  placeholder="e.g. 14 Savile Row"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="account-address-line-2"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#141F1A]"
                >
                  Address Line 2{" "}
                  <span className="font-normal lowercase text-[#5C5751]">
                    (optional)
                  </span>
                </label>
                <input
                  id="account-address-line-2"
                  name="addressLine2"
                  type="text"
                  autoComplete="address-line2"
                  disabled={savingAddress}
                  value={addressLine2Input}
                  onChange={(e) => setAddressLine2Input(e.target.value)}
                  placeholder="Flat, apartment, or floor"
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15 disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="account-town-city"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#141F1A]"
                  >
                    Town / City
                  </label>
                  <input
                    id="account-town-city"
                    name="townCity"
                    type="text"
                    autoComplete="address-level2"
                    required
                    disabled={savingAddress}
                    value={townCityInput}
                    onChange={(e) => setTownCityInput(e.target.value)}
                    placeholder="e.g. London"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-sm text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="account-postcode"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#141F1A]"
                  >
                    Postcode
                  </label>
                  <input
                    id="account-postcode"
                    name="postcode"
                    type="text"
                    autoComplete="postal-code"
                    required
                    disabled={savingAddress}
                    value={postcodeInput}
                    onChange={(e) => setPostcodeInput(e.target.value)}
                    placeholder="e.g. SW1A 1AA"
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-sm uppercase text-[#141F1A] placeholder:normal-case placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-[#D5CEC2] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeAddressModal}
                  disabled={savingAddress}
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#D5CEC2] bg-[#FAF7F2] px-5 py-2 text-xs font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAddress}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#192721] px-6 py-2 text-xs font-semibold text-[#FAF7F2] shadow-xs transition hover:bg-[#243830] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {savingAddress ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    "Save Delivery Address"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
