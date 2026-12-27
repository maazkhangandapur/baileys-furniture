import "server-only";

import { createHmac } from "node:crypto";

import {
  getOrderRateLimitConfig,
  type OrderRateLimitPolicy,
} from "./config.server";
import { createOrderBackendClient } from "./database.server";
import { OrderRateLimitUnavailableError } from "./errors";

export type OrderRateLimitResult = Readonly<{
  allowed: boolean;
  retryAfterSeconds: number;
}>;

function keyedHash(namespace: string, value: string): string {
  const { secret } = getOrderRateLimitConfig();
  return createHmac("sha256", secret)
    .update(`${namespace}\0${value}`, "utf8")
    .digest("hex");
}

async function consumeHash(
  hash: string,
  policy: OrderRateLimitPolicy,
): Promise<OrderRateLimitResult> {
  let result;
  try {
    result = await createOrderBackendClient()
      .rpc("consume_order_submission_rate_limit", {
        p_key_hashes: [hash],
        p_max_requests: policy.maximum,
        p_window_seconds: policy.windowSeconds,
      })
      .single();
  } catch {
    throw new OrderRateLimitUnavailableError();
  }
  if (
    result.error ||
    !result.data ||
    typeof result.data.allowed !== "boolean" ||
    !Number.isSafeInteger(result.data.retry_after_seconds)
  ) {
    throw new OrderRateLimitUnavailableError();
  }
  return {
    allowed: result.data.allowed,
    retryAfterSeconds: Math.max(1, result.data.retry_after_seconds),
  };
}

async function consumeDimension(
  namespace: string,
  value: string,
  policy: OrderRateLimitPolicy,
): Promise<OrderRateLimitResult> {
  return consumeHash(keyedHash(namespace, value), policy);
}

export async function consumePreVerificationOrderRateLimits(
  sessionId: string,
  idempotencyKey: string,
): Promise<OrderRateLimitResult> {
  const config = getOrderRateLimitConfig();
  for (const [namespace, value, limit] of [
    ["global", "guest-cod-orders", config.global],
    ["session", sessionId, config.session],
    ["idempotency", idempotencyKey, config.idempotency],
  ] as const) {
    const result = await consumeDimension(namespace, value, limit);
    if (!result.allowed) return result;
  }
  return { allowed: true, retryAfterSeconds: 1 };
}

export function consumeCustomerOrderRateLimit(
  email: string,
): Promise<OrderRateLimitResult> {
  const config = getOrderRateLimitConfig();
  return consumeDimension(
    "customer-email",
    email.trim().toLowerCase(),
    config.email,
  );
}
