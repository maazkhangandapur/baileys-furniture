import "server-only";

import Stripe from "stripe";

let stripeClient: Stripe | null = null;

/**
 * Returns the singleton Stripe instance.
 * Throws a descriptive error if STRIPE_SECRET_KEY is missing from environment.
 */
export function getStripe(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();

  if (!secretKey) {
    throw new Error(
      "Missing required environment variable: STRIPE_SECRET_KEY. Please configure it in your environment (e.g., .env.local).",
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey, {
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

/**
 * Proxy export allowing direct usage (e.g. `stripe.paymentIntents.create`)
 * while ensuring lazy initialization and descriptive error throwing if the key is missing.
 */
export const stripe = new Proxy({} as Stripe, {
  get(_target, prop, receiver) {
    const client = getStripe();
    const value = Reflect.get(client, prop, receiver);
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
});

export default stripe;
