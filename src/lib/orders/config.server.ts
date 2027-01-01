import "server-only";

export type OrderBackendConfig = Readonly<{
  supabaseUrl: string;
  serviceRoleKey: string;
}>;

export type OrderRateLimitPolicy = Readonly<{
  maximum: number;
  windowSeconds: number;
}>;

export type OrderRateLimitConfig = Readonly<{
  secret: string;
  global: OrderRateLimitPolicy;
  session: OrderRateLimitPolicy;
  email: OrderRateLimitPolicy;
  idempotency: OrderRateLimitPolicy;
}>;

export type OrderSessionConfig = Readonly<{
  signingSecret: string;
  ttlSeconds: number;
}>;

let cachedBackendConfig: OrderBackendConfig | undefined;
let cachedRateLimitConfig: OrderRateLimitConfig | undefined;
let cachedSessionConfig: OrderSessionConfig | undefined;

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required order backend configuration: ${name}`);
  return value;
}

function boundedInteger(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`Invalid order backend configuration: ${name}`);
  }
  return value;
}

function secureSecret(name: string): string {
  const value = required(name);
  if (value.length < 32 || value.length > 1024) {
    throw new Error(`Order backend secret does not meet length requirements: ${name}`);
  }
  return value;
}

function policy(
  prefix: string,
  maximum: number,
  windowSeconds: number,
): OrderRateLimitPolicy {
  return Object.freeze({
    maximum: boundedInteger(`${prefix}_MAXIMUM`, maximum, 1, 100),
    windowSeconds: boundedInteger(
      `${prefix}_WINDOW_SECONDS`,
      windowSeconds,
      10,
      86_400,
    ),
  });
}

export function isOrderPlacementEnabled(): boolean {
  return process.env.ORDER_PLACEMENT_ENABLED?.trim().toLowerCase() === "true";
}

export function getOrderBackendConfig(): OrderBackendConfig {
  if (cachedBackendConfig) return cachedBackendConfig;

  const url = new URL(required("NEXT_PUBLIC_SUPABASE_URL"));
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must use HTTP or HTTPS");
  }
  const serviceRoleKey = secureSecret("SUPABASE_SERVICE_ROLE_KEY");

  cachedBackendConfig = Object.freeze({
    supabaseUrl: url.toString().replace(/\/$/, ""),
    serviceRoleKey,
  });
  return cachedBackendConfig;
}

export function getOrderRateLimitConfig(): OrderRateLimitConfig {
  if (cachedRateLimitConfig) return cachedRateLimitConfig;

  cachedRateLimitConfig = Object.freeze({
    secret: secureSecret("ORDER_RATE_LIMIT_SECRET"),
    global: policy("ORDER_GLOBAL_RATE_LIMIT", 100, 300),
    session: policy("ORDER_SESSION_RATE_LIMIT", 6, 900),
    email: policy("ORDER_EMAIL_RATE_LIMIT", 4, 3600),
    idempotency: policy("ORDER_IDEMPOTENCY_RATE_LIMIT", 8, 3600),
  });
  return cachedRateLimitConfig;
}

export function getOrderSessionConfig(): OrderSessionConfig {
  if (cachedSessionConfig) return cachedSessionConfig;

  cachedSessionConfig = Object.freeze({
    signingSecret: secureSecret("ORDER_SESSION_SIGNING_SECRET"),
    ttlSeconds: boundedInteger("ORDER_SESSION_TTL_SECONDS", 3600, 300, 86_400),
  });
  return cachedSessionConfig;
}
