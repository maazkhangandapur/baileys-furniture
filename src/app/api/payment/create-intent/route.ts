import { previewCurrentServerCheckout } from "@/lib/checkout/server";
import { isOrderPlacementEnabled } from "@/lib/orders/config.server";
import {
  resolveOrderExpectedOrigin,
  resolveVerifiedOrderSessionId,
} from "@/lib/orders/origin.server";
import { handleCreatePaymentIntentPost } from "@/lib/orders/payment-intent-http";
import { consumeProcessRateLimit } from "@/lib/server/request-throttle";
import { stripe } from "@/lib/stripe";

const RATE_LIMIT = 15;
const RATE_WINDOW_MS = 60_000;

export async function POST(request: Request): Promise<Response> {
  const placementEnabled = isOrderPlacementEnabled();
  return handleCreatePaymentIntentPost(request, {
    placementEnabled,
    expectedOrigin: resolveOrderExpectedOrigin(request, placementEnabled),
    isRateLimited: (req) =>
      consumeProcessRateLimit(req, "payment-create-intent", RATE_LIMIT, RATE_WINDOW_MS),
    verifySession: resolveVerifiedOrderSessionId,
    previewCheckout: previewCurrentServerCheckout,
    createStripeIntent: ({ amount, currency, receipt_email, metadata }) =>
      stripe.paymentIntents.create({
        amount,
        currency,
        receipt_email,
        metadata,
        automatic_payment_methods: {
          enabled: true,
        },
      }),
  });
}
