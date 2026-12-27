export type StripePaymentVerificationCode =
  | "PAYMENT_AMOUNT_MISMATCH"
  | "INVALID_PAYMENT_VERIFICATION";

export type VerifiableStripePaymentIntent = Readonly<{
  id: string;
  status: string;
  currency: string;
  amount: number;
  amount_received?: number | null;
  metadata?: Readonly<Record<string, string | undefined | null>> | null;
}>;

export type StripePaymentVerificationResult =
  | Readonly<{ ok: true }>
  | Readonly<{
      ok: false;
      code: StripePaymentVerificationCode;
      message: string;
    }>;

export function verifyStripePaymentIntent(
  paymentIntent: VerifiableStripePaymentIntent,
  expectedAmountPence: number,
  verifiedSessionId?: string | null,
): StripePaymentVerificationResult {
  if (
    !Number.isSafeInteger(expectedAmountPence) ||
    expectedAmountPence <= 0
  ) {
    return {
      ok: false,
      code: "INVALID_PAYMENT_VERIFICATION",
      message: "Invalid payment verification.",
    };
  }

  if (paymentIntent.amount !== expectedAmountPence) {
    return {
      ok: false,
      code: "PAYMENT_AMOUNT_MISMATCH",
      message: "Payment amount mismatch.",
    };
  }

  const intentSessionId =
    typeof paymentIntent.metadata?.orderSessionId === "string"
      ? paymentIntent.metadata.orderSessionId.trim()
      : "";

  if (
    paymentIntent.status !== "succeeded" ||
    paymentIntent.currency.toLowerCase() !== "gbp" ||
    (typeof paymentIntent.amount_received === "number" &&
      paymentIntent.amount_received < expectedAmountPence) ||
    (intentSessionId &&
      verifiedSessionId &&
      intentSessionId !== verifiedSessionId)
  ) {
    return {
      ok: false,
      code: "INVALID_PAYMENT_VERIFICATION",
      message: "Invalid payment verification.",
    };
  }

  return { ok: true };
}
