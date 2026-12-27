import { getSiteUrl } from "@/lib/site-url";
import { isOrderPlacementEnabled } from "@/lib/orders/config.server";
import { handleOrderPost } from "@/lib/orders/http";
import { createOrderAtomically } from "@/lib/orders/persistence.server";
import {
  consumeCustomerOrderRateLimit,
  consumePreVerificationOrderRateLimits,
} from "@/lib/orders/rate-limit.server";
import { prepareServerOrderTransaction } from "@/lib/orders/server";
import { verifyOrderSession } from "@/lib/orders/session.server";
import { verifyOrderTurnstile } from "@/lib/orders/turnstile.server";

function unavailable(): Response {
  return Response.json(
    {
      ok: false,
      error: {
        code: "ORDER_PLACEMENT_UNAVAILABLE",
        message: "The order result could not be confirmed. Retry without changing the checkout details.",
      },
    },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

export async function POST(request: Request): Promise<Response> {
  const placementEnabled = isOrderPlacementEnabled();
  try {
    return await handleOrderPost(request, {
      placementEnabled,
      expectedOrigin: placementEnabled ? getSiteUrl().origin : "",
      verifySession: verifyOrderSession,
      consumePreVerificationRateLimits: consumePreVerificationOrderRateLimits,
      verifyTurnstile: verifyOrderTurnstile,
      consumeCustomerRateLimit: consumeCustomerOrderRateLimit,
      async placeOrder(orderRequest) {
        const prepared = await prepareServerOrderTransaction(orderRequest);
        return createOrderAtomically(prepared);
      },
    });
  } catch {
    return unavailable();
  }
}
