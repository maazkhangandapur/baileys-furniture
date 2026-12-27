import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  handleStripeWebhookPost,
  type StripeWebhookRpcClient,
} from "../../../../lib/orders/stripe-webhook.ts";

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (!stripeClient) {
    const key =
      process.env.STRIPE_SECRET_KEY?.trim() ||
      "sk_test_placeholder_for_webhook_verification";
    stripeClient = new Stripe(key, {
      apiVersion: "2026-10-28.endive",
      typescript: true,
      appInfo: {
        name: "Baileys Furniture",
        version: "0.1.0",
      },
    });
  }
  return stripeClient;
}

function getSupabaseAdmin(): StripeWebhookRpcClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing Supabase admin environment variables (NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).",
    );
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleStripeWebhookPost(request, {
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    constructEvent: (rawBody, signature, secret) =>
      getStripe().webhooks.constructEvent(rawBody, signature, secret),
    getSupabaseAdmin,
  });
}
