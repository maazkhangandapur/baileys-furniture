"use client";

import dynamic from "next/dynamic";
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
import {
  clearCheckoutRedirectDraft,
  loadCheckoutRedirectDraft,
  parseStripeRedirectParams,
  saveCheckoutRedirectDraft,
  type CheckoutRedirectDraft,
} from "@/lib/checkout/redirect-recovery";
import type { SafeOrderConfirmation } from "@/lib/orders/foundation";
import { createClient } from "@/lib/supabase/client";

const StripePaymentForm = dynamic(
  () => import("@/components/checkout/StripePaymentForm"),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-white p-6 text-sm text-neutral-600">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-400 border-t-neutral-950" />
        Loading secure payment form...
      </div>
    ),
  },
);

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
  turnstileBypass = process.env.NODE_ENV === "development" ||
    process.env.NEXT_PUBLIC_TURNSTILE_BYPASS_DEV === "true",
  initialGuest,
  isAuthenticated = false,
}: Readonly<{
  orderPlacementEnabled: boolean;
  orderProtection: Readonly<{ siteKey: string; action: string }> | null;
  turnstileBypass?: boolean;
  initialGuest?: Partial<GuestCheckoutDetails>;
  isAuthenticated?: boolean;
}>) {
  const isDevBypass = Boolean(turnstileBypass);
  const { basket, hydrated, clear } = useBasket();
  const [guest, setGuest] = useState<GuestCheckoutDetails>(() => ({
    ...emptyGuest,
    ...initialGuest,
  }));
  const [floorNumber, setFloorNumber] = useState(0);
  const [floorInput, setFloorInput] = useState("0");
  const [hasSuitableWorkingLift, setHasSuitableWorkingLift] = useState(false);
  const [assemblyLineIndexes, setAssemblyLineIndexes] = useState<number[]>([]);
  const [preview, setPreview] = useState<CheckoutPreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [reviewedLinesSignature, setReviewedLinesSignature] = useState<
    string | null
  >(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [confirmation, setConfirmation] =
    useState<SafeOrderConfirmation | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<
    "cash_on_delivery" | "online"
  >("cash_on_delivery");
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [clientSecretLinesSignature, setClientSecretLinesSignature] = useState<
    string | null
  >(null);
  const [intentLoading, setIntentLoading] = useState(false);
  const [intentError, setIntentError] = useState<string | null>(null);
  const [onlinePaymentId, setOnlinePaymentId] = useState<string | null>(null);
  const [pendingRedirect, setPendingRedirect] = useState<{
    paymentIntentId: string;
    draft: CheckoutRedirectDraft;
  } | null>(null);
  const [processingRedirect, setProcessingRedirect] = useState<{
    paymentIntentId: string;
    draft: CheckoutRedirectDraft | null;
  } | null>(null);
  type PaidOrderRecovery = Readonly<{
    paymentIntentId: string;
    lines: CheckoutRedirectDraft["lines"];
    guest: GuestCheckoutDetails;
    floorNumber: number;
    hasSuitableWorkingLift: boolean;
    assemblyLineIndexes: readonly number[];
    idempotencyKey: string;
  }>;
  const [paidOrderRecovery, setPaidOrderRecovery] =
    useState<PaidOrderRecovery | null>(null);
  const succeededPaymentIntentId = paidOrderRecovery?.paymentIntentId ?? null;
  const [orderSessionReady, setOrderSessionReady] = useState(
    !orderPlacementEnabled || isDevBypass,
  );
  const [turnstileToken, setTurnstileToken] = useState<string | null>(
    isDevBypass ? "dev-bypass-turnstile-token" : null,
  );
  const [protectionError, setProtectionError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const activeController = useRef<AbortController | null>(null);
  const orderAttemptKey = useRef<string | null>(null);
  const turnstileWidget = useRef<TurnstileWidgetHandle | null>(null);
  const redirectRecoveryAttempted = useRef(false);
  const redirectSubmitStarted = useRef(false);
  const previousLinesSignature = useRef<string | null>(null);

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

  const linesSignature = useMemo(() => JSON.stringify(lines), [lines]);

  const establishOrderSession = useCallback(async () => {
    if (!orderPlacementEnabled) return;
    if (!isDevBypass) {
      setOrderSessionReady(false);
    }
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
      if (isDevBypass) {
        setOrderSessionReady(true);
        setProtectionError(null);
      } else {
        setProtectionError(
          "Secure order verification is unavailable. Refresh checkout and try again later.",
        );
      }
    }
  }, [isDevBypass, orderPlacementEnabled]);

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

  const invalidateCurrentReview = useCallback(() => {
    setReviewed(false);
    setReviewedLinesSignature(null);
    requestSequence.current += 1;
    activeController.current?.abort();
    setLoading(false);
    orderAttemptKey.current = null;
    setClientSecret(null);
    setClientSecretLinesSignature(null);
    setIntentError(null);
    clearCheckoutRedirectDraft();
  }, []);

  useEffect(() => {
    if (!hydrated || lines.length === 0) {
      previousLinesSignature.current = linesSignature;
      return;
    }

    if (
      pendingRedirect ||
      processingRedirect ||
      paidOrderRecovery ||
      (typeof window !== "undefined" &&
        parseStripeRedirectParams(window.location.search) !== null)
    ) {
      previousLinesSignature.current = linesSignature;
      return;
    }

    const linesChanged =
      previousLinesSignature.current !== null &&
      previousLinesSignature.current !== linesSignature;
    previousLinesSignature.current = linesSignature;

    const controller = new AbortController();
    activeController.current?.abort();
    activeController.current = controller;
    const sequence = ++requestSequence.current;
    const timer = window.setTimeout(() => {
      if (linesChanged) {
        invalidateCurrentReview();
      }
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
  }, [
    hydrated,
    lines.length,
    linesSignature,
    pendingRedirect,
    processingRedirect,
    paidOrderRecovery,
    requestPreview,
    invalidateCurrentReview,
  ]);

  async function performReview() {
    setReviewed(true);
    setReviewedLinesSignature(linesSignature);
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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void performReview();
  }

  async function handlePlaceOrder() {
    if (
      !orderPlacementEnabled ||
      placing ||
      !isReviewCurrent ||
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
      setTurnstileToken(isDevBypass ? "dev-bypass-turnstile-token" : null);
      setPlacing(false);
    }
  }

  function updateGuest(field: keyof GuestCheckoutDetails, value: string) {
    invalidateCurrentReview();
    setGuest((current) => ({ ...current, [field]: value }));
  }

  const isReviewCurrent = reviewed && reviewedLinesSignature === linesSignature;
  const activeClientSecret =
    clientSecret && clientSecretLinesSignature === linesSignature
      ? clientSecret
      : null;

  const isAdvancePaymentOnly =
    preview?.payment.method === "advance_payment_required";
  const effectivePaymentMethod = isAdvancePaymentOnly
    ? "online"
    : selectedPaymentMethod;
  const websiteTotalPence = preview?.payment.websiteOrderPaymentTotalPence;

  const initPaymentIntent = useCallback(
    async (
      checkoutPayload: {
        lines: typeof lines;
        guest: GuestCheckoutDetails;
        delivery: { floorNumber: number; hasSuitableWorkingLift: boolean };
        assemblyLineIndexes: number[];
      },
      targetLinesSignature: string,
    ) => {
      setIntentLoading(true);
      setIntentError(null);

      try {
        const response = await fetch("/api/payment/create-intent/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify(checkoutPayload),
        });
        const payload = (await response.json()) as {
          clientSecret?: string;
          error?: string;
        };
        if (!response.ok || !payload.clientSecret) {
          throw new Error(
            payload.error || "Unable to initialize secure online payment.",
          );
        }
        setClientSecret(payload.clientSecret);
        setClientSecretLinesSignature(targetLinesSignature);
      } catch (err) {
        setIntentError(
          err instanceof Error
            ? err.message
            : "Unable to initialize secure payment. Please retry.",
        );
        setClientSecret(null);
        setClientSecretLinesSignature(null);
      } finally {
        setIntentLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (
      pendingRedirect ||
      !isReviewCurrent ||
      !preview?.validationPassed ||
      effectivePaymentMethod !== "online" ||
      !websiteTotalPence ||
      websiteTotalPence <= 0 ||
      !orderSessionReady ||
      activeClientSecret
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void initPaymentIntent(
        {
          lines,
          guest,
          delivery: { floorNumber, hasSuitableWorkingLift },
          assemblyLineIndexes,
        },
        linesSignature,
      );
    }, 0);

    return () => window.clearTimeout(timer);
  }, [
    pendingRedirect,
    isReviewCurrent,
    preview?.validationPassed,
    effectivePaymentMethod,
    websiteTotalPence,
    orderSessionReady,
    activeClientSecret,
    lines,
    linesSignature,
    guest,
    floorNumber,
    hasSuitableWorkingLift,
    assemblyLineIndexes,
    initPaymentIntent,
  ]);

  const submitCardOrder = useCallback(
    async (params: {
      paymentIntentId: string;
      orderLines: CheckoutRedirectDraft["lines"];
      orderGuest: GuestCheckoutDetails;
      orderFloor: number;
      orderLift: boolean;
      orderAssembly: readonly number[];
      idempotencyKey: string;
      token: string;
    }) => {
      setPlacing(true);
      setRequestError(null);

      try {
        const response = await fetch("/api/orders/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({
            lines: params.orderLines,
            guest: params.orderGuest,
            delivery: {
              floorNumber: params.orderFloor,
              hasSuitableWorkingLift: params.orderLift,
            },
            assemblyLineIndexes: params.orderAssembly,
            idempotencyKey: params.idempotencyKey,
            paymentMethod: "card",
            paymentIntentId: params.paymentIntentId,
            turnstileToken: params.token,
          }),
        });

        const payload = (await response.json()) as OrderApiResponse;
        if (!response.ok || !payload.ok) {
          if (!payload.ok && payload.error.code === "ORDER_SESSION_REQUIRED") {
            void establishOrderSession();
          }
          const baseMessage = payload.ok
            ? "The order was not confirmed."
            : payload.error.message;
          setRequestError(
            `${baseMessage} Your payment succeeded (Ref: ${params.paymentIntentId}) — do not pay again; retry confirmation or contact support with this reference.`,
          );
          return false;
        }

        setOnlinePaymentId(params.paymentIntentId);
        setConfirmation(payload.confirmation);
        clear();
        clearCheckoutRedirectDraft();
        setPaidOrderRecovery(null);
        setProcessingRedirect(null);
        orderAttemptKey.current = null;
        return true;
      } catch {
        setRequestError(
          "The order result could not be confirmed. Your payment succeeded (Ref: " +
            params.paymentIntentId +
            "). Retry without changing details or contact support with this reference.",
        );
        return false;
      } finally {
        turnstileWidget.current?.reset();
        setTurnstileToken(isDevBypass ? "dev-bypass-turnstile-token" : null);
        setPlacing(false);
      }
    },
    [isDevBypass, establishOrderSession, clear],
  );

  const handleBeforeStripeConfirm = useCallback(() => {
    const idempotencyKey = orderAttemptKey.current ?? crypto.randomUUID();
    orderAttemptKey.current = idempotencyKey;
    saveCheckoutRedirectDraft({
      lines,
      guest,
      floorNumber,
      hasSuitableWorkingLift,
      assemblyLineIndexes,
      idempotencyKey,
      savedAt: Date.now(),
    });
  }, [lines, guest, floorNumber, hasSuitableWorkingLift, assemblyLineIndexes]);

  const handleOnlinePaymentSuccess = useCallback(
    async (paymentIntentId: string) => {
      const idempotencyKey = orderAttemptKey.current ?? crypto.randomUUID();
      orderAttemptKey.current = idempotencyKey;

      const recovery: PaidOrderRecovery = {
        paymentIntentId,
        lines,
        guest,
        floorNumber,
        hasSuitableWorkingLift,
        assemblyLineIndexes,
        idempotencyKey,
      };
      setPaidOrderRecovery(recovery);

      if (!orderSessionReady || !turnstileToken) {
        setProtectionError(
          "Complete the anti-bot verification below to confirm your order (you will not be charged again).",
        );
        return;
      }

      await submitCardOrder({
        paymentIntentId,
        orderLines: lines,
        orderGuest: guest,
        orderFloor: floorNumber,
        orderLift: hasSuitableWorkingLift,
        orderAssembly: assemblyLineIndexes,
        idempotencyKey,
        token: turnstileToken,
      });
    },
    [
      lines,
      guest,
      floorNumber,
      hasSuitableWorkingLift,
      assemblyLineIndexes,
      orderSessionReady,
      turnstileToken,
      submitCardOrder,
    ],
  );

  const handleRetryPaidOrderConfirmation = useCallback(async () => {
    const draftSource =
      paidOrderRecovery ??
      (processingRedirect?.draft
        ? {
            paymentIntentId: processingRedirect.paymentIntentId,
            lines: processingRedirect.draft.lines,
            guest: processingRedirect.draft.guest,
            floorNumber: processingRedirect.draft.floorNumber,
            hasSuitableWorkingLift:
              processingRedirect.draft.hasSuitableWorkingLift,
            assemblyLineIndexes: processingRedirect.draft.assemblyLineIndexes,
            idempotencyKey: processingRedirect.draft.idempotencyKey,
          }
        : null);

    if (!draftSource) return;

    if (!orderSessionReady || !turnstileToken) {
      setProtectionError(
        "Complete the anti-bot verification before confirming the order.",
      );
      return;
    }

    await submitCardOrder({
      paymentIntentId: draftSource.paymentIntentId,
      orderLines: draftSource.lines,
      orderGuest: draftSource.guest,
      orderFloor: draftSource.floorNumber,
      orderLift: draftSource.hasSuitableWorkingLift,
      orderAssembly: draftSource.assemblyLineIndexes,
      idempotencyKey: draftSource.idempotencyKey,
      token: turnstileToken,
    });
  }, [
    paidOrderRecovery,
    processingRedirect,
    orderSessionReady,
    turnstileToken,
    submitCardOrder,
  ]);

  // Detect returning Stripe 3DS redirect params and restore saved checkout draft
  useEffect(() => {
    if (!hydrated || redirectRecoveryAttempted.current) return;
    redirectRecoveryAttempted.current = true;

    if (typeof window === "undefined") return;
    const redirectParams = parseStripeRedirectParams(window.location.search);
    if (!redirectParams) return;

    const savedDraft = loadCheckoutRedirectDraft();
    window.history.replaceState(null, "", window.location.pathname);

    const timer = window.setTimeout(() => {
      if (savedDraft) {
        setGuest(savedDraft.guest);
        setFloorNumber(savedDraft.floorNumber);
        setFloorInput(String(savedDraft.floorNumber));
        setHasSuitableWorkingLift(savedDraft.hasSuitableWorkingLift);
        setAssemblyLineIndexes([...savedDraft.assemblyLineIndexes]);
        setSelectedPaymentMethod("online");
        orderAttemptKey.current = savedDraft.idempotencyKey;
      }

      if (redirectParams.redirectStatus === "succeeded") {
        if (savedDraft) {
          setPaidOrderRecovery({
            paymentIntentId: redirectParams.paymentIntentId,
            lines: savedDraft.lines,
            guest: savedDraft.guest,
            floorNumber: savedDraft.floorNumber,
            hasSuitableWorkingLift: savedDraft.hasSuitableWorkingLift,
            assemblyLineIndexes: savedDraft.assemblyLineIndexes,
            idempotencyKey: savedDraft.idempotencyKey,
          });
          setPendingRedirect({
            paymentIntentId: redirectParams.paymentIntentId,
            draft: savedDraft,
          });
        } else {
          setRequestError(
            `Your card authentication succeeded (Ref: ${redirectParams.paymentIntentId}), but your session draft expired. Please contact support with this reference.`,
          );
        }
      } else if (redirectParams.redirectStatus === "processing") {
        setProcessingRedirect({
          paymentIntentId: redirectParams.paymentIntentId,
          draft: savedDraft,
        });
      } else {
        clearCheckoutRedirectDraft();
        setRequestError(
          "Card authentication was not completed. Please review your details and try again.",
        );
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [hydrated]);

  // Complete order placement automatically once session & Turnstile are ready after 3DS return
  useEffect(() => {
    if (
      !pendingRedirect ||
      !orderSessionReady ||
      !turnstileToken ||
      redirectSubmitStarted.current
    ) {
      return;
    }

    redirectSubmitStarted.current = true;
    const timer = window.setTimeout(() => {
      void submitCardOrder({
        paymentIntentId: pendingRedirect.paymentIntentId,
        orderLines: pendingRedirect.draft.lines,
        orderGuest: pendingRedirect.draft.guest,
        orderFloor: pendingRedirect.draft.floorNumber,
        orderLift: pendingRedirect.draft.hasSuitableWorkingLift,
        orderAssembly: pendingRedirect.draft.assemblyLineIndexes,
        idempotencyKey: pendingRedirect.draft.idempotencyKey,
        token: turnstileToken,
      }).finally(() => {
        setPendingRedirect(null);
        redirectSubmitStarted.current = false;
      });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [pendingRedirect, orderSessionReady, turnstileToken, submitCardOrder]);

  if (!hydrated) {
    return (
      <p className="rounded-3xl border border-[#D5CEC2] bg-white p-8 text-sm text-[#3D3832] shadow-sm">
        Loading checkout…
      </p>
    );
  }
  if (confirmation) {
    return (
      <div>
        <section className="rounded-3xl border border-[#D5CEC2] bg-white px-6 py-12 text-center shadow-sm sm:px-10">
          <p className="text-xs font-bold tracking-[0.18em] text-[#192721] uppercase">
            Order confirmed
          </p>
          <h2 className="mt-3 font-serif text-3xl font-semibold text-[#141F1A]">
            Thank you for your order
          </h2>
          <p className="mt-4 text-[#3D3832]">
            Your reference is{" "}
            <strong className="font-mono text-[#141F1A]">
              {confirmation.orderReference}
            </strong>
            .
          </p>
          {onlinePaymentId ? (
            <>
              <p className="mt-2 text-[#3D3832]">
                Payment method:{" "}
                <strong className="text-[#141F1A]">
                  Card / Digital Wallet (Paid Online)
                </strong>
              </p>
              <p className="mt-1 text-xs text-[#5C5751]">
                Stripe Transaction ID: {onlinePaymentId}
              </p>
              <p className="mt-2 text-[#3D3832]">
                Total paid:{" "}
                <strong className="text-[#141F1A]">
                  {formatPence(confirmation.orderPaymentTotalPence)}
                </strong>
              </p>
            </>
          ) : (
            <p className="mt-2 text-[#3D3832]">
              Cash on Delivery total:{" "}
              <strong className="text-[#141F1A]">
                {formatPence(confirmation.orderPaymentTotalPence)}
              </strong>
            </p>
          )}
          {confirmation.assemblyTotalPence > 0 ? (
            <p className="mt-2 text-sm text-[#3D3832]">
              Assembly payable to the technician after completion:{" "}
              {formatPence(confirmation.assemblyTotalPence)}
            </p>
          ) : null}
          {isAuthenticated ? (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/account/"
                className="inline-flex min-h-12 items-center rounded-xl bg-[#192721] px-6 font-semibold text-[#FAF7F2] transition hover:bg-[#243830]"
              >
                View Order in Account
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-12 items-center rounded-xl border border-[#D5CEC2] bg-white px-6 font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0]"
              >
                Continue shopping
              </Link>
            </div>
          ) : (
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href={`/track-order/?ref=${encodeURIComponent(confirmation.orderReference)}`}
                className="inline-flex min-h-12 items-center rounded-xl bg-[#192721] px-6 font-semibold text-[#FAF7F2] transition hover:bg-[#243830]"
              >
                Track Order
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-12 items-center rounded-xl border border-[#D5CEC2] bg-white px-6 font-semibold text-[#141F1A] transition hover:bg-[#EFEAE0]"
              >
                Continue shopping
              </Link>
            </div>
          )}
        </section>

        {!isAuthenticated && guest.email.trim() ? (
          <div className="mx-auto mt-8 max-w-xl">
            <GuestAccountConversionCard
              fullName={guest.fullName}
              email={guest.email}
              mobile={guest.mobile}
              townCity={guest.townCity}
            />
          </div>
        ) : null}
      </div>
    );
  }
  if (pendingRedirect) {
    return (
      <section className="rounded-3xl border border-[#D5CEC2] bg-white px-6 py-14 text-center shadow-sm sm:px-10">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#D5CEC2] border-t-[#192721] animate-spin" />
        <h2 className="mt-5 font-serif text-2xl font-semibold text-[#141F1A]">
          Finalizing your 3DS card payment…
        </h2>
        <p className="mt-2 text-sm text-[#3D3832]">
          Your bank authentication succeeded (Ref:{" "}
          <span className="font-mono">{pendingRedirect.paymentIntentId}</span>).
          Please keep this window open while we confirm your order.
        </p>
        {requestError ? (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {requestError}
          </p>
        ) : null}
        {protectionError ? (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {protectionError}
          </p>
        ) : null}
        {!isDevBypass && orderProtection && !turnstileToken ? (
          <div className="mx-auto mt-6 max-w-sm text-left">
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
          </div>
        ) : null}
      </section>
    );
  }
  if (processingRedirect) {
    return (
      <section className="rounded-3xl border border-[#D5CEC2] bg-white px-6 py-14 text-center shadow-sm sm:px-10">
        <p className="text-xs font-bold tracking-[0.18em] text-[#9A7B3E] uppercase">
          Payment processing
        </p>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-[#141F1A]">
          Payment processing — Ref:{" "}
          <span className="font-mono">{processingRedirect.paymentIntentId}</span>
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#3D3832]">
          Your bank or payment provider is still processing this card
          authorization. Do not place another payment. Keep your reference{" "}
          <span className="font-mono font-semibold text-[#141F1A]">
            {processingRedirect.paymentIntentId}
          </span>{" "}
          and check confirmation below once authorization completes, or contact
          support if it remains pending.
        </p>
        {requestError ? (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {requestError}
          </p>
        ) : null}
        {protectionError ? (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {protectionError}
          </p>
        ) : null}
        {!isDevBypass && orderProtection && !turnstileToken ? (
          <div className="mx-auto mt-6 max-w-sm text-left">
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
          </div>
        ) : null}
        {processingRedirect.draft ? (
          <button
            type="button"
            onClick={() => void handleRetryPaidOrderConfirmation()}
            disabled={placing || !orderSessionReady || !turnstileToken}
            className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-[#192721] px-6 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#243830] disabled:cursor-not-allowed disabled:bg-neutral-400"
          >
            {placing ? "Checking order confirmation..." : "Check Order Confirmation"}
          </button>
        ) : null}
      </section>
    );
  }
  if (succeededPaymentIntentId && paidOrderRecovery) {
    return (
      <section className="rounded-3xl border border-[#D5CEC2] bg-white px-6 py-14 text-center shadow-sm sm:px-10">
        <p className="text-xs font-bold tracking-[0.18em] text-[#9A7B3E] uppercase">
          Payment authorized
        </p>
        <h2 className="mt-3 font-serif text-2xl font-semibold text-[#141F1A]">
          Finish confirming your order
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[#3D3832]">
          Your card payment succeeded (Stripe Ref:{" "}
          <span className="font-mono font-semibold text-[#141F1A]">
            {succeededPaymentIntentId}
          </span>
          ), so you will <strong>not</strong> be charged again. Click below to
          complete saving your order.
        </p>
        {requestError ? (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {requestError}
          </p>
        ) : null}
        {protectionError ? (
          <p className="mx-auto mt-4 max-w-md rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
            {protectionError}
          </p>
        ) : null}
        {!isDevBypass && orderProtection && !turnstileToken ? (
          <div className="mx-auto mt-6 max-w-sm text-left">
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
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => void handleRetryPaidOrderConfirmation()}
          disabled={placing || !orderSessionReady || !turnstileToken}
          className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-[#192721] px-6 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#243830] disabled:cursor-not-allowed disabled:bg-neutral-400"
        >
          {placing
            ? "Confirming order..."
            : "Retry Order Confirmation (No Additional Charge)"}
        </button>
      </section>
    );
  }
  if (basket.lines.length === 0) {
    return (
      <div className="rounded-3xl border border-[#D5CEC2] bg-white px-6 py-14 text-center shadow-sm">
        <h2 className="font-serif text-3xl font-semibold text-[#141F1A]">
          Your basket is empty
        </h2>
        <p className="mt-3 text-sm text-[#3D3832]">
          Add a configured product before entering delivery details.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-[#192721] px-6 font-semibold text-[#FAF7F2] transition hover:bg-[#243830]"
        >
          Browse furniture
        </Link>
      </div>
    );
  }

  const fieldErrors = isReviewCurrent ? preview?.guest.fieldErrors ?? {} : {};
  const assemblyOffers = preview?.assembly.availableLines ?? [];

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <form onSubmit={handleSubmit} className="space-y-6">
        <section aria-labelledby="contact-heading" className="rounded-3xl border border-[#D5CEC2] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold tracking-[0.18em] text-[#9A7B3E] uppercase">
              {isAuthenticated ? "Account checkout" : "Guest checkout"}
            </p>
            {isAuthenticated ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-[11px] font-medium text-[#141F1A]">
                <svg className="h-3 w-3 shrink-0 text-[#9A7B3E]" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                <span>Pre-filled from your saved details</span>
              </span>
            ) : null}
          </div>
          <h2 id="contact-heading" className="mt-2 font-serif text-2xl font-semibold tracking-tight text-[#141F1A] sm:text-3xl">
            Delivery details
          </h2>
          <p className="mt-2.5 text-sm leading-6 text-[#3D3832]">
            {isAuthenticated
              ? "Your saved profile and latest delivery details have been pre-filled below. Feel free to review or edit any field before placing your order."
              : orderPlacementEnabled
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

        <section aria-labelledby="access-heading" className="rounded-3xl border border-[#D5CEC2] bg-white p-5 shadow-sm sm:p-7">
          <h2 id="access-heading" className="font-serif text-xl font-semibold text-[#141F1A]">
            Floor and access
          </h2>
          <p className="mt-2 text-sm text-[#3D3832]">Ground floor and upper floors with a suitable working lift have no handling charge. Without a lift, the charge is £10 × floor number, once per order.</p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field id="floorNumber" label="Floor number">
              <input
                id="floorNumber"
                name="floorNumber"
                type="number"
                min={0}
                max={50}
                inputMode="numeric"
                required
                value={floorInput}
                onChange={(event) => {
                  const raw = event.target.value;
                  if (raw === "") {
                    invalidateCurrentReview();
                    setFloorInput("");
                    return;
                  }
                  const next = Number(raw);
                  if (Number.isSafeInteger(next) && next >= 0 && next <= 50) {
                    invalidateCurrentReview();
                    setFloorInput(raw);
                    setFloorNumber(next);
                    if (next === 0) {
                      setHasSuitableWorkingLift(false);
                    }
                  }
                }}
                onBlur={() => {
                  const trimmed = floorInput.trim();
                  const parsed = trimmed === "" ? 0 : Number(trimmed);
                  const normalized =
                    Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 50
                      ? parsed
                      : 0;
                  setFloorInput(String(normalized));
                  setFloorNumber(normalized);
                  if (normalized === 0) {
                    setHasSuitableWorkingLift(false);
                  }
                }}
                className="checkout-input"
              />
            </Field>
            {floorNumber > 0 ? (
              <fieldset>
                <legend className="text-sm font-semibold text-[#141F1A]">Suitable working lift</legend>
                <label className="mt-2 flex min-h-12 items-center gap-3 rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-4">
                  <input type="checkbox" checked={hasSuitableWorkingLift} onChange={(event) => {
                    invalidateCurrentReview();
                    setHasSuitableWorkingLift(event.target.checked);
                  }} />
                  <span className="text-sm text-[#141F1A]">A suitable working lift is available</span>
                </label>
              </fieldset>
            ) : null}
          </div>
        </section>

        {assemblyOffers.length > 0 ? (
          <fieldset className="rounded-3xl border border-[#D5CEC2] bg-white p-5 shadow-sm sm:p-7">
            <legend className="px-1 font-serif text-xl font-semibold text-[#141F1A]">
              Optional assembly
            </legend>
            <p className="mt-1 text-sm leading-6 text-[#3D3832]">Assembly is paid directly to the technician after completion and is never included in the website order-payment total.</p>
            <div className="mt-4 space-y-3">
              {assemblyOffers.map((offer) => (
                <label key={offer.lineIndex} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#D5CEC2] bg-[#FAF7F2]/60 p-4 transition hover:border-[#192721]">
                  <input type="checkbox" className="mt-1" checked={assemblyLineIndexes.includes(offer.lineIndex)} onChange={(event) => {
                    invalidateCurrentReview();
                    setAssemblyLineIndexes((current) => event.target.checked ? [...current, offer.lineIndex].sort((a, b) => a - b) : current.filter((index) => index !== offer.lineIndex));
                  }} />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold text-[#141F1A]">{offer.productName}</span>
                    <span className="mt-1 block text-[#3D3832]">{offer.label}: {formatPence(offer.unitChargePence)}{offer.quantity > 1 ? ` × ${offer.quantity}` : ""}</span>
                  </span>
                  <span className="text-sm font-semibold text-[#141F1A]">{formatPence(offer.totalChargePence)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
      </form>

      <aside className="rounded-3xl border border-[#D5CEC2] bg-white p-6 shadow-sm lg:sticky lg:top-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B3E]">
          Verified Totals
        </p>
        <h2 className="mt-1 font-serif text-xl font-semibold text-[#141F1A]">
          Order preview
        </h2>
        <p className="mt-2 text-xs leading-5 text-[#5C5751]">All catalogue prices and eligibility are recalculated on the server.</p>
        {!isReviewCurrent ? <p className="mt-4 rounded-xl border border-[#D5CEC2] bg-[#EFEAE0]/70 p-3 text-sm text-[#3D3832]">Review the current details to refresh delivery eligibility and totals.</p> : null}
        <div className="mt-5 space-y-3 text-sm" aria-live="polite" aria-busy={loading}>
          <SummaryRow label="Merchandise" value={preview?.payment.merchandiseSubtotalPence === null || preview?.payment.merchandiseSubtotalPence === undefined ? "Pending" : formatPence(preview.payment.merchandiseSubtotalPence)} />
          <SummaryRow label="Delivery" value={preview?.delivery.eligible ? "Free" : "Not confirmed"} />
          <SummaryRow label="Floor handling" value={preview ? formatPence(preview.floorHandling.chargePence) : "Pending"} />
          <SummaryRow label="Assembly (pay technician)" value={preview ? formatPence(preview.assembly.technicianPaymentTotalPence) : "£0.00"} />
          <div className="border-t border-[#D5CEC2] pt-4">
            <SummaryRow label="Order-payment preview" value={preview?.payment.websiteOrderPaymentTotalPence === null || preview?.payment.websiteOrderPaymentTotalPence === undefined ? "Unavailable" : formatPence(preview.payment.websiteOrderPaymentTotalPence)} strong />
          </div>
        </div>

        {isReviewCurrent && preview ? (
          <div className={`mt-5 rounded-xl p-4 text-sm leading-6 ${preview.delivery.eligible ? "border border-[#192721]/20 bg-[#EFEAE0]/70 text-[#141F1A]" : "border border-amber-200 bg-amber-50 text-amber-900"}`} role="status">
            {preview.delivery.message}
          </div>
        ) : null}
        {isReviewCurrent && preview && preview.payment.method !== "not_ready" ? (
          <p className="mt-4 text-sm leading-6 text-[#3D3832]">
            {preview.payment.method === "cod_available"
              ? "This basket is eligible for Cash on Delivery, so payment would be made when the order is delivered."
              : "This basket contains an advance-payment-only item, so the whole basket requires advance payment. Please select Card / Online Payment below to complete this order."}
          </p>
        ) : null}
        {requestError ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{requestError}</p> : null}
        {protectionError ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{protectionError}</p> : null}
        {isReviewCurrent && preview && !preview.basket.readyForCheckout ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">One or more basket items are no longer valid. Return to your basket to review them.</p> : null}

        <button type="button" onClick={() => void performReview()} disabled={loading || placing} className="mt-6 min-h-12 w-full rounded-xl bg-[#192721] px-5 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#243830] disabled:cursor-wait disabled:bg-neutral-400">
          {loading ? "Checking securely…" : isReviewCurrent ? "Update secure preview" : "Review delivery and totals"}
        </button>
        {orderPlacementEnabled ? (
          <>
            {isReviewCurrent && preview?.validationPassed ? (
              <div className="mt-5 rounded-2xl border border-[#D5CEC2] bg-[#EFEAE0]/60 p-4">
                <h3 className="text-sm font-semibold text-[#141F1A]">
                  Select payment method
                </h3>
                <div className="mt-3 space-y-2.5">
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                      effectivePaymentMethod === "cash_on_delivery"
                        ? "border-[#192721] bg-white shadow-2xs"
                        : "border-[#D5CEC2] bg-white/75 hover:bg-white"
                    } ${
                      preview.payment.method !== "cod_available"
                        ? "cursor-not-allowed opacity-60"
                        : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cash_on_delivery"
                      disabled={preview.payment.method !== "cod_available"}
                      checked={effectivePaymentMethod === "cash_on_delivery"}
                      onChange={() => {
                        setSelectedPaymentMethod("cash_on_delivery");
                        setRequestError(null);
                      }}
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141F1A]">
                          Cash on Delivery
                        </span>
                        <span className="rounded-md bg-[#EFEAE0] px-2 py-0.5 text-xs font-medium text-[#3D3832]">
                          Pay on arrival
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5C5751]">
                        {preview.payment.method === "cod_available"
                          ? "Pay cash directly to the delivery team when your order arrives."
                          : "Not available for this basket (advance payment required)."}
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                      effectivePaymentMethod === "online"
                        ? "border-[#192721] bg-white shadow-2xs"
                        : "border-[#D5CEC2] bg-white/75 hover:bg-white"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="online"
                      checked={effectivePaymentMethod === "online"}
                      onChange={() => {
                        setSelectedPaymentMethod("online");
                        setRequestError(null);
                      }}
                      className="mt-1"
                    />
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141F1A]">
                          Card / Online Payment
                        </span>
                        <span className="rounded-md bg-[#192721] px-2 py-0.5 text-xs font-semibold text-[#D4AF63]">
                          Card / Wallets
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#5C5751]">
                        Debit/Credit Card, Apple Pay, Google Pay via Stripe.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            ) : null}

            {isDevBypass ? (
              <div className="mt-4 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                <span className="font-semibold">Local Dev Mode:</span> Anti-bot verification is automatically bypassed.
              </div>
            ) : orderProtection ? (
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

            {effectivePaymentMethod === "online" && isReviewCurrent && preview?.validationPassed ? (
              <div className="mt-4">
                {intentLoading ? (
                  <div className="flex items-center justify-center gap-2.5 rounded-xl border border-[#D5CEC2] bg-white p-6 text-sm text-[#3D3832]">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D5CEC2] border-t-[#192721]" />
                    Initializing secure online payment...
                  </div>
                ) : null}

                {intentError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    <p className="font-semibold">Payment setup error</p>
                    <p className="mt-1 text-xs">{intentError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setClientSecret(null);
                        setClientSecretLinesSignature(null);
                      }}
                      className="mt-3 text-xs font-semibold text-red-800 underline underline-offset-2 hover:text-red-950"
                    >
                      Retry payment setup
                    </button>
                  </div>
                ) : null}

                {activeClientSecret && websiteTotalPence && websiteTotalPence > 0 ? (
                  <>
                    {!turnstileToken && !isDevBypass ? (
                      <p className="mb-2 text-xs font-medium text-[#9A7B3E]">
                        Complete the security check above to enable card payment.
                      </p>
                    ) : null}
                    <StripePaymentForm
                      clientSecret={activeClientSecret}
                      amountPence={websiteTotalPence}
                      onBeforeConfirm={handleBeforeStripeConfirm}
                      onSuccess={handleOnlinePaymentSuccess}
                      onError={(err) => setRequestError(err)}
                      disabled={placing || loading || !orderSessionReady || !turnstileToken}
                    />
                  </>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handlePlaceOrder()}
                disabled={
                  placing ||
                  loading ||
                  !isReviewCurrent ||
                  !preview?.validationPassed ||
                  preview.payment.method !== "cod_available" ||
                  !orderSessionReady ||
                  !turnstileToken
                }
                className="mt-3 min-h-12 w-full rounded-xl bg-[#192721] px-5 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#243830] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
              >
                {placing ? "Placing order securely..." : "Place Cash on Delivery order"}
              </button>
            )}
          </>
        ) : (
          <button type="button" disabled className="mt-3 min-h-12 w-full cursor-not-allowed rounded-xl bg-neutral-200 px-5 text-sm font-semibold text-neutral-600">
            Online ordering temporarily paused
          </button>
        )}
        <p className="mt-3 text-xs leading-5 text-[#5C5751]">
          {orderPlacementEnabled
            ? "Your order is created only after the server rechecks the basket, delivery eligibility and totals."
            : "Reviewing these details will not create an order or collect payment while online checkout is paused."}
        </p>
        <Link href="/basket/" className="mt-4 inline-block text-sm font-semibold text-[#192721] underline underline-offset-4 transition hover:text-[#9A7B3E]">Return to basket</Link>
      </aside>
    </div>
  );
}

function Field({ id, label, error, className = "", children }: Readonly<{ id: string; label: string; error?: string; className?: string; children: React.ReactNode }>) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-[#141F1A]">{label}</label>
      <div className="mt-2">{children}</div>
      {error ? <p id={`${id}-error`} className="mt-1 text-sm text-red-700" role="alert">{error}</p> : null}
    </div>
  );
}

function SummaryRow({ label, value, strong = false }: Readonly<{ label: string; value: string; strong?: boolean }>) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={strong ? "font-semibold text-[#141F1A]" : "text-[#3D3832]"}>{label}</span>
      <span className={strong ? "font-serif text-xl font-bold text-[#141F1A]" : "font-semibold text-[#141F1A]"}>{value}</span>
    </div>
  );
}

function GuestAccountConversionCard({
  fullName,
  email,
  mobile,
  townCity,
}: Readonly<{
  fullName: string;
  email: string;
  mobile: string;
  townCity: string;
}>) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingAccount, setExistingAccount] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const cleanEmail = email.trim();
  const formattedCity = townCity
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word
        .split("-")
        .map((part) =>
          part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : "",
        )
        .join("-"),
    )
    .join(" ");

  async function handleActivateAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || statusMessage) return;

    setError(null);
    setExistingAccount(false);

    if (!cleanEmail) {
      setError("A valid checkout email address is required to activate your account.");
      return;
    }

    if (password.length < 6) {
      setError("Please choose a password of at least 6 characters.");
      return;
    }

    const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] ?? "";
    const lastName = nameParts.slice(1).join(" ");
    const cleanMobile = mobile.trim();

    setSubmitting(true);

    try {
      const supabase = createClient();
      const emailRedirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/callback/?next=/account/`
          : undefined;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            first_name: firstName,
            last_name: lastName,
            phone: cleanMobile || null,
          },
          emailRedirectTo,
        },
      });

      if (signUpError) {
        const lower = signUpError.message.toLowerCase();
        if (
          lower.includes("already registered") ||
          lower.includes("already exists") ||
          lower.includes("user_already_exists")
        ) {
          setExistingAccount(true);
          setError(
            "An account with this email already exists. Please sign in to view this order in your account.",
          );
        } else if (lower.includes("password")) {
          setError("Please choose a stronger password (at least 6 characters).");
        } else if (lower.includes("rate limit") || lower.includes("too many")) {
          setError("Too many requests. Please wait a moment and try again.");
        } else {
          setError(
            signUpError.message || "We could not create your account right now. Please try again.",
          );
        }
        setSubmitting(false);
        return;
      }

      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setExistingAccount(true);
        setError(
          "An account with this email already exists. Please sign in to view this order in your account.",
        );
        setSubmitting(false);
        return;
      }

      if (data.session) {
        setStatusMessage("Account created! Redirecting to your customer hub...");
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/account/");
        return;
      }

      setConfirmationSent(true);
      setStatusMessage(
        `Account created! Please check ${cleanEmail} for your confirmation link to access your customer hub.`,
      );
      setSubmitting(false);
    } catch {
      setError("Unable to reach our account service right now. Please check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-3xl border border-[#D5CEC2] bg-white p-6 text-left shadow-sm">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D5CEC2] bg-[#EFEAE0] text-[#9A7B3E]">
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </span>
        <div>
          <h2 className="font-serif text-xl font-bold tracking-tight text-[#141F1A]">
            Save your details for effortless tracking
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#3D3832]">
            Create a password to securely link this order to your new Baileys account, manage delivery dates, and auto-fill your{" "}
            {formattedCity ? `${formattedCity} delivery` : "delivery"} address on future orders.
          </p>
        </div>
      </div>

      <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-3.5 py-2 text-xs text-[#3D3832]">
        <svg
          className="h-3.5 w-3.5 shrink-0 text-[#9A7B3E]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.8}
            d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
          />
        </svg>
        <span className="truncate">
          Creating account for: <strong className="font-semibold text-[#141F1A]">{cleanEmail}</strong>
        </span>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900"
        >
          <p className="font-medium">{statusMessage}</p>
          {confirmationSent ? (
            <Link
              href="/login/?next=/account/"
              className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-[#192721] px-4 text-xs font-semibold text-[#FAF7F2] transition hover:bg-[#243830]"
            >
              Sign in to Customer Hub
            </Link>
          ) : null}
        </div>
      ) : (
        <form onSubmit={handleActivateAccount} className="mt-5 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-xs font-medium leading-relaxed text-red-800"
            >
              <p>{error}</p>
              {existingAccount ? (
                <Link
                  href="/login/?next=/account/"
                  className="mt-2 inline-block font-semibold text-[#192721] underline underline-offset-2 hover:text-[#9A7B3E]"
                >
                  Sign in to your account
                </Link>
              ) : null}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="guest-conversion-password"
              className="block text-xs font-semibold tracking-wider text-[#141F1A] uppercase"
            >
              Password
            </label>
            <input
              id="guest-conversion-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              disabled={submitting}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Choose a password (min 6 characters)"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] px-4 py-2.5 text-sm text-[#141F1A] placeholder:text-[#5C5751]/70 outline-none transition focus:border-[#192721] focus:bg-white focus:ring-2 focus:ring-[#192721]/15 disabled:opacity-60"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#192721] px-5 py-3 text-sm font-medium text-[#FAF7F2] shadow-sm transition hover:bg-[#243830] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                <span>Activating account...</span>
              </>
            ) : (
              "Activate Account & Save Address"
            )}
          </button>
        </form>
      )}
    </div>
  );
}
