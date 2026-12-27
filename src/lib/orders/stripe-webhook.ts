import Stripe from "stripe";

export type StripeWebhookRpcClient = Readonly<{
  rpc: (
    fn: "reconcile_stripe_order_payment" | "fail_stripe_order_payment",
    args: {
      p_payment_intent_id: string;
      p_order_reference: string | null;
    },
  ) => PromiseLike<{ error: { message?: string } | null }>;
}>;

export type StripeWebhookDependencies = Readonly<{
  webhookSecret?: string;
  constructEvent: (
    rawBody: string,
    signature: string,
    secret: string,
  ) => Stripe.Event;
  getSupabaseAdmin: () => StripeWebhookRpcClient;
}>;

const RESPONSE_HEADERS: HeadersInit = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function json(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: RESPONSE_HEADERS,
  });
}

function extractOrderReference(paymentIntent: Stripe.PaymentIntent): string | null {
  const metadata = paymentIntent.metadata ?? {};
  const raw = metadata.orderReference || metadata.order_reference || null;
  return typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
}

export async function handleStripeWebhookPost(
  request: Request,
  dependencies: StripeWebhookDependencies,
): Promise<Response> {
  const webhookSecret = dependencies.webhookSecret?.trim();
  if (!webhookSecret) {
    return json({ error: "Stripe webhook secret is not configured." }, 500);
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return json({ error: "Missing stripe-signature header." }, 400);
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return json({ error: "Failed to read request body." }, 400);
  }

  let event: Stripe.Event;
  try {
    event = dependencies.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    return json({ error: "Webhook signature verification failed." }, 400);
  }

  try {
    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      const supabase = dependencies.getSupabaseAdmin();

      const { error } = await supabase.rpc("reconcile_stripe_order_payment", {
        p_payment_intent_id: paymentIntent.id,
        p_order_reference: extractOrderReference(paymentIntent),
      });

      if (error) {
        return json({ error: "Failed to reconcile order payment." }, 500);
      }
    } else if (event.type === "payment_intent.payment_failed") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      const supabase = dependencies.getSupabaseAdmin();

      const { error } = await supabase.rpc("fail_stripe_order_payment", {
        p_payment_intent_id: paymentIntent.id,
        p_order_reference: extractOrderReference(paymentIntent),
      });

      if (error) {
        return json({ error: "Failed to record payment failure." }, 500);
      }
    }

    return json({ received: true }, 200);
  } catch {
    return json({ error: "Internal server error." }, 500);
  }
}
