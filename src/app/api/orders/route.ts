import Stripe from "stripe";

import {
  sendAdminOrderNotificationEmail,
  sendOrderConfirmationEmail,
} from "@/lib/email/dispatcher";
import { isOrderPlacementEnabled } from "@/lib/orders/config.server";
import { OrderPaymentVerificationError } from "@/lib/orders/errors";
import type { OrderSnapshotDraft } from "@/lib/orders/foundation";
import { handleOrderPost } from "@/lib/orders/http";
import {
  isOrderDevBypassEnabled,
  resolveOrderExpectedOrigin,
} from "@/lib/orders/origin.server";
import { verifyStripePaymentIntent } from "@/lib/orders/payment-verification";
import { createOrderAtomically } from "@/lib/orders/persistence.server";
import {
  consumeCustomerOrderRateLimit,
  consumePreVerificationOrderRateLimits,
} from "@/lib/orders/rate-limit.server";
import { prepareServerOrderTransaction } from "@/lib/orders/server";
import { verifyOrderSession } from "@/lib/orders/session.server";
import { verifyOrderTurnstile } from "@/lib/orders/turnstile.server";
import { createClient } from "@/lib/supabase/server";

function dispatchCreatedOrderEmails(
  orderReference: string,
  snapshot: OrderSnapshotDraft,
): void {
  void sendOrderConfirmationEmail({ orderReference, snapshot });
  void sendAdminOrderNotificationEmail({ orderReference, snapshot });
}

async function resolveAuthenticatedOrderUserId(): Promise<string | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user?.id) return null;
    return user.id;
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const placementEnabled = isOrderPlacementEnabled();
  return handleOrderPost(request, {
    placementEnabled,
    expectedOrigin: resolveOrderExpectedOrigin(request, placementEnabled),
    verifySession: (req) => {
      if (isOrderDevBypassEnabled()) {
        try {
          return verifyOrderSession(req) ?? "dev-bypass-session-id";
        } catch {
          return "dev-bypass-session-id";
        }
      }
      return verifyOrderSession(req);
    },
    consumePreVerificationRateLimits: consumePreVerificationOrderRateLimits,
    verifyTurnstile: async (token: string) => {
      if (
        isOrderDevBypassEnabled() &&
        (token === "dev-bypass-turnstile-token" ||
          process.env.TURNSTILE_BYPASS_DEV === "true")
      ) {
        return { status: "valid" as const };
      }
      return verifyOrderTurnstile(token);
    },
    consumeCustomerRateLimit: consumeCustomerOrderRateLimit,
    async placeOrder(orderRequest, sessionId) {
      const [prepared, authenticatedUserId] = await Promise.all([
        prepareServerOrderTransaction(orderRequest),
        resolveAuthenticatedOrderUserId(),
      ]);

      if (orderRequest.paymentMethod === "card") {
        const paymentIntentId = orderRequest.paymentIntentId;
        if (!paymentIntentId) {
          throw new OrderPaymentVerificationError(
            "INVALID_PAYMENT_VERIFICATION",
            "A valid paymentIntentId is required.",
          );
        }

        const { stripe } = await import("@/lib/stripe");
        let paymentIntent: Stripe.PaymentIntent;
        try {
          paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
        } catch (error) {
          if (error instanceof Stripe.errors.StripeInvalidRequestError) {
            throw new OrderPaymentVerificationError(
              "INVALID_PAYMENT_VERIFICATION",
              "Invalid payment verification.",
            );
          }
          throw error;
        }

        const verification = verifyStripePaymentIntent(
          paymentIntent,
          prepared.snapshot.totals.totalPence,
          sessionId,
        );
        if (!verification.ok) {
          throw new OrderPaymentVerificationError(
            verification.code,
            verification.message,
          );
        }

        const result = await createOrderAtomically(
          prepared,
          paymentIntentId,
          authenticatedUserId,
        );

        try {
          await stripe.paymentIntents.update(paymentIntentId, {
            metadata: {
              ...paymentIntent.metadata,
              orderReference: result.confirmation.orderReference,
              ...(result.orderId ? { orderId: result.orderId } : {}),
            },
          });
        } catch {
          // Fail-soft: metadata update failure does not abort committed order
        }

        if (result.outcome === "created") {
          dispatchCreatedOrderEmails(
            result.confirmation.orderReference,
            prepared.snapshot,
          );
        }
        return result;
      }

      const result = await createOrderAtomically(
        prepared,
        undefined,
        authenticatedUserId,
      );
      if (result.outcome === "created") {
        dispatchCreatedOrderEmails(
          result.confirmation.orderReference,
          prepared.snapshot,
        );
      }
      return result;
    },
  });
}
