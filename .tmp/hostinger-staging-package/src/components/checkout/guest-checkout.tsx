"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { useBasket } from "@/components/basket/basket-provider";
import {
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from "@/components/checkout/turnstile-widget";
import type { GuestCheckoutDetails } from "@/lib/checkout/contract";
import type { CheckoutPreviewResult } from "@/lib/checkout/engine";
import type { SafeOrderConfirmation } from "@/lib/orders/foundation";

type CheckoutApiResponse =
  | Readonly<{ ok: true; preview: CheckoutPreviewResult }>
  | Readonly<{ ok: false; error: Readonly<{ code: string; message: string }> }>;

type OrderApiResponse =
  | Readonly<{ ok: true; confirmation: SafeOrderConfirmation }>
  | Readonly<{ ok: false; error: Readonly<{ code: string; message: string }> }>;

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

const emptyGuest: GuestCheckoutDetails = {
  fullName: "",
  email: "",
  mobile: "",
  addressLine1: "",
  addressLine2: "",
  townCity: "",
  postcode: "",
  deliveryInstructions: "",
};

function formatPence(value: number): string {
  return gbp.format(value / 100);
}

export function GuestCheckout({
  orderPlacementEnabled,
  orderProtection,
}: Readonly<{
  orderPlacementEnabled: boolean;
  orderProtection: Readonly<{ siteKey: string; action: string }> | null;
}>) {
  const { basket, hydrated, clear } = useBasket();
  const [guest, setGuest] = useState<GuestCheckoutDetails>(emptyGuest);
  const [floorNumber, setFloorNumber] = useState(0);
  const [hasSuitableWorkingLift, setHasSuitableWorkingLift] = useState(false);
  const [assemblyLineIndexes, setAssemblyLineIndexes] = useState<number[]>([]);
  const [preview, setPreview] = useState<CheckoutPreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [confirmation, setConfirmation] =
    useState<SafeOrderConfirmation | null>(null);
  const [orderSessionReady, setOrderSessionReady] = useState(
    !orderPlacementEnabled,
  );
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [protectionError, setProtectionError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const orderAttemptKey = useRef<string | null>(null);
  const turnstileWidget = useRef<TurnstileWidgetHandle | null>(null);

  const lines = useMemo(
    () =>
      basket.lines.map((line) => ({
        productCode: line.productCode,
        selectedOptionValueIds: line.selectedOptionValueIds,
        optionValueQuantities: line.optionValueQuantities,
        quantity: line.quantity,
        companionItems: line.companionItems,
      })),
    [basket.lines],
  );

  const establishOrderSession = useCallback(async () => {
    if (!orderPlacementEnabled) return;
    setOrderSessionReady(false);
    try {
      const response = await fetch("/api/orders/session/", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("session unavailable");
      setOrderSessionReady(true);
      setProtectionError(null);
    } catch {
      setProtectionError(
        "Secure order verification is unavailable. Refresh checkout and try again later.",
      );
    }
  }, [orderPlacementEnabled]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void establishOrderSession();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [establishOrderSession]);

  const requestPreview = useCallback(async function requestPreview(
    requestGuest: GuestCheckoutDetails,
    requestFloor: number,
    requestLift: boolean,
    requestAssembly: readonly number[],
    signal: AbortSignal,
    sequence: number,
  ): Promise<void> {
    const response = await fetch("/api/checkout/preview/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      signal,
      body: JSON.stringify({
        lines,
        guest: requestGuest,
        delivery: {
          floorNumber: requestFloor,
          hasSuitableWorkingLift: requestLift,
        },
        assemblyLineIndexes: requestAssembly,
      }),
    });
    const payload = (await response.json()) as CheckoutApiResponse;
    if (sequence !== requestSequence.current) return;
    if (!response.ok || !payload.ok) {
      setRequestError(
        payload.ok ? "Checkout could not be reviewed." : payload.error.message,
      );
      setPreview(null);
      return;
    }
    setRequestError(null);
    setPreview(payload.preview);
    setAssemblyLineIndexes((current) =>
      current.filter((index) =>
        payload.preview.assembly.availableLines.some(
          (line) => line.lineIndex === index,
        ),
      ),
    );
  }, [lines]);

  useEffect(() => {
    if (!hydrated || lines.length === 0) return;
    const controller = new AbortController();
    activeController.current?.abort();
    activeController.current = controller;
    const sequence = ++requestSequence.current;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void requestPreview(emptyGuest, 0, false, [], controller.signal, sequence)
        .catch(() => {
          if (!controller.signal.aborted && sequence === requestSequence.current) {
            setRequestError("Checkout validation is temporarily unavailable.");
          }
        })
        .finally(() => {
          if (sequence === requestSequence.current) setLoading(false);
        });
    }, 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hydrated, lines, requestPreview]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewed(true);
    activeController.current?.abort();
    const controller = new AbortController();
    activeController.current = controller;
    const sequence = ++requestSequence.current;
    setLoading(true);
    setRequestError(null);
    try {
      await requestPreview(
        guest,
        floorNumber,
        hasSuitableWorkingLift,
        assemblyLineIndexes,
        controller.signal,
        sequence,
      );
    } catch {
      if (!controller.signal.aborted && sequence === requestSequence.current) {
        setRequestError("Checkout validation is temporarily unavailable.");
      }
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }

  async function handlePlaceOrder() {
    if (
      !orderPlacementEnabled ||
      placing ||
      !reviewed ||
      !preview?.validationPassed ||
      preview.payment.method !== "cod_available"
    ) {
      setRequestError(
        "Review the current basket and delivery details before placing the order.",
      );
      return;
    }
    if (!orderSessionReady || !turnstileToken) {
      setProtectionError(
        "Complete the anti-bot verification before placing the order.",
      );
      return;
    }

    const idempotencyKey = orderAttemptKey.current ?? crypto.randomUUID();
    orderAttemptKey.current = idempotencyKey;
    setPlacing(true);
    setRequestError(null);
    try {
      const response = await fetch("/api/orders/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          lines,
          guest,
          delivery: { floorNumber, hasSuitableWorkingLift },
          assemblyLineIndexes,
          idempotencyKey,
          paymentMethod: "cash_on_delivery",
          turnstileToken,
        }),
      });
      const payload = (await response.json()) as OrderApiResponse;
      if (!response.ok || !payload.ok) {
        if (!payload.ok && payload.error.code === "ORDER_SESSION_REQUIRED") {
          void establishOrderSession();
        }
        setRequestError(
          payload.ok ? "The order was not confirmed." : payload.error.message,
        );
        return;
      }
      setConfirmation(payload.confirmation);
      clear();
      orderAttemptKey.current = null;
    } catch {
      setRequestError(
        "The order result could not be confirmed. Your basket is unchanged; retry without changing these details.",
      );
    } finally {
      turnstileWidget.current?.reset();
      setTurnstileToken(null);
      setPlacing(false);
    }
  }

  function updateGuest(field: keyof GuestCheckoutDetails, value: string) {
    invalidateCurrentReview();
    setGuest((current) => ({ ...current, [field]: value }));
  }

  function invalidateCurrentReview() {
    setReviewed(false);
    requestSequence.current += 1;
    activeController.current?.abort();
    setLoading(false);
    orderAttemptKey.current = null;
  }

  if (!hydrated) {
    return <p className="rounded-2xl border border-stone-200 bg-white p-8">Loading checkout…</p>;
  }
  if (confirmation) {
    return (
      <section className="rounded-3xl border border-emerald-200 bg-white px-6 py-12 text-center sm:px-10">
        <p className="text-xs font-semibold tracking-[0.18em] text-emerald-800 uppercase">Order confirmed</p>
        <h1 className="mt-3 text-3xl font-semibold text-neutral-950">Thank you for your order</h1>
        <p className="mt-4 text-neutral-700">
          Your reference is <strong>{confirmation.orderReference}</strong>.
        </p>
        <p className="mt-2 text-neutral-700">
          Cash on Delivery total: <strong>{formatPence(confirmation.orderPaymentTotalPence)}</strong>
        </p>
        {confirmation.assemblyTotalPence > 0 ? (
          <p className="mt-2 text-sm text-neutral-600">
            Assembly payable to the technician after completion: {formatPence(confirmation.assemblyTotalPence)}
          </p>
        ) : null}
        <Link href="/" className="mt-7 inline-flex min-h-12 items-center rounded-xl bg-neutral-950 px-6 font-semibold text-white">
          Continue shopping
        </Link>
      </section>
    );
  }
  if (basket.lines.length === 0) {
    return (
      <div className="rounded-3xl border border-stone-200 bg-white px-6 py-14 text-center">
        <h1 className="text-3xl font-semibold text-neutral-950">Your basket is empty</h1>
        <p className="mt-3 text-neutral-600">Add a configured product before entering delivery details.</p>
        <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-neutral-950 px-6 font-semibold text-white">
          Browse furniture
        </Link>
      </div>
    );
  }

  const fieldErrors = reviewed ? preview?.guest.fieldErrors ?? {} : {};
  const assemblyOffers = preview?.assembly.availableLines ?? [];

  return (
    <form onSubmit={handleSubmit} className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="space-y-6">
        <section aria-labelledby="contact-heading" className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
          <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">Guest checkout</p>
          <h1 id="contact-heading" className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950">Delivery details</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            {orderPlacementEnabled
              ? "No account or SMS verification is required. Your details are saved only when an order is confirmed."
              : "No account or SMS verification is required. Your details are used only for this checkout preview and are not saved."}
          </p>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <Field id="fullName" label="Full name" error={fieldErrors.fullName}>
              <input id="fullName" name="fullName" autoComplete="name" required value={guest.fullName} onChange={(event) => updateGuest("fullName", event.target.value)} className="checkout-input" />
            </Field>
            <Field id="email" label="Email" error={fieldErrors.email}>
              <input id="email" name="email" type="email" autoComplete="email" required value={guest.email} onChange={(event) => updateGuest("email", event.target.value)} className="checkout-input" />
            </Field>
            <Field id="mobile" label="UK mobile number" error={fieldErrors.mobile}>
              <input id="mobile" name="mobile" type="tel" inputMode="tel" autoComplete="tel" required value={guest.mobile} onChange={(event) => updateGuest("mobile", event.target.value)} className="checkout-input" />
            </Field>
            <Field id="addressLine1" label="Address line 1" error={fieldErrors.addressLine1}>
              <input id="addressLine1" name="addressLine1" autoComplete="address-line1" required value={guest.addressLine1} onChange={(event) => updateGuest("addressLine1", event.target.value)} className="checkout-input" />
            </Field>
            <Field id="addressLine2" label="Address line 2 (optional)" error={fieldErrors.addressLine2}>
              <input id="addressLine2" name="addressLine2" autoComplete="address-line2" value={guest.addressLine2} onChange={(event) => updateGuest("addressLine2", event.target.value)} className="checkout-input" />
            </Field>
            <Field id="townCity" label="Town or city" error={fieldErrors.townCity}>
              <input id="townCity" name="townCity" autoComplete="address-level2" required value={guest.townCity} onChange={(event) => updateGuest("townCity", event.target.value)} className="checkout-input" />
            </Field>
            <Field id="postcode" label="UK postcode" error={fieldErrors.postcode}>
              <input id="postcode" name="postcode" autoComplete="postal-code" required value={guest.postcode} onChange={(event) => updateGuest("postcode", event.target.value)} className="checkout-input uppercase" />
            </Field>
          </div>
          <Field id="deliveryInstructions" label="Delivery instructions (optional)" error={fieldErrors.deliveryInstructions} className="mt-5">
            <textarea id="deliveryInstructions" name="deliveryInstructions" rows={3} maxLength={500} value={guest.deliveryInstructions} onChange={(event) => updateGuest("deliveryInstructions", event.target.value)} className="checkout-input resize-y" />
          </Field>
        </section>

        <section aria-labelledby="access-heading" className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
          <h2 id="access-heading" className="text-xl font-semibold text-neutral-950">Floor and access</h2>
          <p className="mt-2 text-sm text-neutral-600">Ground floor and upper floors with a suitable working lift have no handling charge. Without a lift, the charge is £10 × floor number, once per order.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field id="floorNumber" label="Floor number">
              <input id="floorNumber" name="floorNumber" type="number" min={0} max={50} inputMode="numeric" required value={floorNumber} onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isSafeInteger(next) && next >= 0 && next <= 50) {
                  invalidateCurrentReview();
                  setFloorNumber(next);
                  if (next === 0) setHasSuitableWorkingLift(false);
                }
              }} className="checkout-input" />
            </Field>
            {floorNumber > 0 ? (
              <fieldset>
                <legend className="text-sm font-semibold text-neutral-800">Suitable working lift</legend>
                <label className="mt-2 flex min-h-12 items-center gap-3 rounded-xl border border-stone-300 px-4">
                  <input type="checkbox" checked={hasSuitableWorkingLift} onChange={(event) => {
                    invalidateCurrentReview();
                    setHasSuitableWorkingLift(event.target.checked);
                  }} />
                  <span className="text-sm">A suitable working lift is available</span>
                </label>
              </fieldset>
            ) : null}
          </div>
        </section>

        {assemblyOffers.length > 0 ? (
          <fieldset className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-7">
            <legend className="px-1 text-xl font-semibold text-neutral-950">Optional assembly</legend>
            <p className="mt-1 text-sm leading-6 text-neutral-600">Assembly is paid directly to the technician after completion and is never included in the website order-payment total.</p>
            <div className="mt-4 space-y-3">
              {assemblyOffers.map((offer) => (
                <label key={offer.lineIndex} className="flex cursor-pointer items-start gap-3 rounded-xl border border-stone-200 p-4">
                  <input type="checkbox" className="mt-1" checked={assemblyLineIndexes.includes(offer.lineIndex)} onChange={(event) => {
                    invalidateCurrentReview();
                    setAssemblyLineIndexes((current) => event.target.checked ? [...current, offer.lineIndex].sort((a, b) => a - b) : current.filter((index) => index !== offer.lineIndex));
                  }} />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold text-neutral-900">{offer.productName}</span>
                    <span className="mt-1 block text-neutral-600">{offer.label}: {formatPence(offer.unitChargePence)}{offer.quantity > 1 ? ` × ${offer.quantity}` : ""}</span>
                  </span>
                  <span className="text-sm font-semibold">{formatPence(offer.totalChargePence)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
      </div>

      <aside className="rounded-2xl border border-stone-200 bg-white p-6 lg:sticky lg:top-6">
        <h2 className="text-xl font-semibold text-neutral-950">Order preview</h2>
        <p className="mt-2 text-xs leading-5 text-neutral-500">All catalogue prices and eligibility are recalculated on the server.</p>
        {!reviewed ? <p className="mt-4 rounded-xl bg-stone-100 p-3 text-sm text-neutral-700">Review the current details to refresh delivery eligibility and totals.</p> : null}
        <div className="mt-5 space-y-3 text-sm" aria-live="polite" aria-busy={loading}>
          <SummaryRow label="Merchandise" value={preview?.payment.merchandiseSubtotalPence === null || preview?.payment.merchandiseSubtotalPence === undefined ? "Pending" : formatPence(preview.payment.merchandiseSubtotalPence)} />
          <SummaryRow label="Delivery" value={preview?.delivery.eligible ? "Free" : "Not confirmed"} />
          <SummaryRow label="Floor handling" value={preview ? formatPence(preview.floorHandling.chargePence) : "Pending"} />
          <SummaryRow label="Assembly (pay technician)" value={preview ? formatPence(preview.assembly.technicianPaymentTotalPence) : "£0.00"} />
          <div className="border-t border-stone-200 pt-4">
            <SummaryRow label="Order-payment preview" value={preview?.payment.websiteOrderPaymentTotalPence === null || preview?.payment.websiteOrderPaymentTotalPence === undefined ? "Unavailable" : formatPence(preview.payment.websiteOrderPaymentTotalPence)} strong />
          </div>
        </div>

        {reviewed && preview ? (
          <div className={`mt-5 rounded-xl p-4 text-sm leading-6 ${preview.delivery.eligible ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`} role="status">
            {preview.delivery.message}
          </div>
        ) : null}
        {reviewed && preview && preview.payment.method !== "not_ready" ? (
          <p className="mt-4 text-sm leading-6 text-neutral-700">
            {preview.payment.method === "cod_available"
              ? "This basket is eligible for Cash on Delivery, so payment would be made when the order is delivered."
              : "This basket contains an advance-payment-only item, so the whole basket requires advance payment. Online payment is not yet available."}
          </p>
        ) : null}
        {requestError ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{requestError}</p> : null}
        {protectionError ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{protectionError}</p> : null}
        {reviewed && preview && !preview.basket.readyForCheckout ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">One or more basket items are no longer valid. Return to your basket to review them.</p> : null}

        <button type="submit" disabled={loading || placing} className="mt-6 min-h-12 w-full rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white disabled:cursor-wait disabled:bg-neutral-400">
          {loading ? "Checking securely…" : reviewed ? "Update secure preview" : "Review delivery and totals"}
        </button>
        {orderPlacementEnabled ? (
          <>
            {orderProtection ? (
              <TurnstileWidget
                ref={turnstileWidget}
                siteKey={orderProtection.siteKey}
                action={orderProtection.action}
                onTokenChange={(token) => {
                  setTurnstileToken(token);
                  if (token) setProtectionError(null);
                }}
                onUnavailable={() => {
                  setTurnstileToken(null);
                  setProtectionError(
                    "Secure anti-bot verification is temporarily unavailable.",
                  );
                }}
              />
            ) : null}
            <button
              type="button"
              onClick={() => void handlePlaceOrder()}
              disabled={
                placing ||
                loading ||
                !reviewed ||
                !preview?.validationPassed ||
                preview.payment.method !== "cod_available" ||
                !orderSessionReady ||
                !turnstileToken
              }
              className="mt-3 min-h-12 w-full rounded-xl bg-emerald-800 px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
            >
              {placing ? "Placing order securely..." : "Place Cash on Delivery order"}
            </button>
          </>
        ) : (
          <button type="button" disabled className="mt-3 min-h-12 w-full cursor-not-allowed rounded-xl bg-neutral-200 px-5 text-sm font-semibold text-neutral-600">
            Online ordering not yet available
          </button>
        )}
        <p className="mt-3 text-xs leading-5 text-neutral-500">
          {orderPlacementEnabled
            ? "Your order is created only after the server rechecks the basket, delivery eligibility and totals."
            : "Reviewing these details will not create an order or collect payment. Online order creation is not yet available."}
        </p>
        <Link href="/basket/" className="mt-4 inline-block text-sm font-semibold text-neutral-700 underline underline-offset-4">Return to basket</Link>
      </aside>
    </form>
  );
}

function Field({ id, label, error, className = "", children }: Readonly<{ id: string; label: string; error?: string; className?: string; children: React.ReactNode }>) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-neutral-800">{label}</label>
      <div className="mt-2">{children}</div>
      {error ? <p id={`${id}-error`} className="mt-1 text-sm text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}

function SummaryRow({ label, value, strong = false }: Readonly<{ label: string; value: string; strong?: boolean }>) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={strong ? "font-semibold text-neutral-900" : "text-neutral-600"}>{label}</span>
      <span className={strong ? "text-xl font-semibold text-neutral-950" : "font-semibold text-neutral-900"}>{value}</span>
    </div>
  );
}
