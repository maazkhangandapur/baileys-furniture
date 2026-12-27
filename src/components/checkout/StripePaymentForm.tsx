"use client";

import { useState, type FormEvent } from "react";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import type { StripeElementsOptions } from "@stripe/stripe-js";
import { stripePromise } from "@/lib/stripe-client";

export type StripePaymentFormProps = Readonly<{
  clientSecret: string;
  amountPence: number;
  onSuccess: (paymentIntentId: string) => void | Promise<void>;
  onError?: (errorMessage: string) => void;
  onBeforeConfirm?: () => void;
  disabled?: boolean;
}>;

function StripePaymentFormInner({
  amountPence,
  onSuccess,
  onError,
  onBeforeConfirm,
  disabled = false,
}: Readonly<Omit<StripePaymentFormProps, "clientSecret">>) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const formattedAmount = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(amountPence / 100);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();

    if (!stripe || !elements || disabled || isProcessing) {
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      onBeforeConfirm?.();

      const returnUrl =
        typeof window !== "undefined"
          ? window.location.href
          : "";

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
        },
        redirect: "if_required",
      });

      if (error) {
        const msg =
          error.message ?? "An error occurred while confirming your payment.";
        setErrorMessage(msg);
        try {
          onError?.(msg);
        } catch {
          // Prevent callback error from escaping
        }
        setIsProcessing(false);
        return;
      }

      if (
        paymentIntent &&
        (paymentIntent.status === "succeeded" ||
          paymentIntent.status === "processing")
      ) {
        await onSuccess(paymentIntent.id);
      } else {
        await onSuccess(paymentIntent?.id ?? "stripe-confirmed");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Payment confirmation failed.";
      setErrorMessage(msg);
      try {
        onError?.(msg);
      } catch {
        // Prevent callback error from escaping
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <PaymentElement
        id="payment-element"
        options={{
          layout: "tabs",
        }}
      />

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {errorMessage}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={!stripe || !elements || isProcessing || disabled}
        className="min-h-12 w-full rounded-xl bg-[#192721] px-5 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#243830] disabled:cursor-not-allowed disabled:bg-neutral-400"
      >
        {isProcessing
          ? "Processing payment..."
          : `Pay & Place Order (${formattedAmount})`}
      </button>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#5C5751]">
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 text-[#9A7B3E]"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
          />
        </svg>
        Secured with 256-bit SSL encryption via Stripe
      </p>
    </form>
  );
}

export function StripePaymentForm({
  clientSecret,
  amountPence,
  onSuccess,
  onError,
  onBeforeConfirm,
  disabled,
}: StripePaymentFormProps) {
  const options: StripeElementsOptions = {
    clientSecret,
    appearance: {
      theme: "stripe",
      variables: {
        colorPrimary: "#192721",
        colorBackground: "#ffffff",
        colorText: "#141F1A",
        colorDanger: "#b91c1c",
        fontFamily: "system-ui, -apple-system, sans-serif",
        borderRadius: "0.75rem",
      },
    },
  };

  return (
    <div className="rounded-2xl border border-[#D5CEC2] bg-[#FAF7F2] p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between border-b border-[#D5CEC2] pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#192721] text-xs font-bold text-[#D4AF63]">
            ✓
          </span>
          <h3 className="text-sm font-semibold text-[#141F1A]">
            Card &amp; Digital Wallets (Stripe)
          </h3>
        </div>
        <span className="text-xs text-[#5C5751]">Apple Pay / Google Pay / Cards</span>
      </div>

      <Elements stripe={stripePromise} options={options}>
        <StripePaymentFormInner
          amountPence={amountPence}
          onSuccess={onSuccess}
          onError={onError}
          onBeforeConfirm={onBeforeConfirm}
          disabled={disabled}
        />
      </Elements>
    </div>
  );
}

export default StripePaymentForm;
