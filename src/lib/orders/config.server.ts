import "server-only";

const TURNSTILE_TEST_KEY_PATTERN = /^[123]x0{10,}(?:AA|AB|BB|FF)$/;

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

export type OrderTurnstileConfig = Readonly<{
  secretKey: string;
  expectedHostname: string;
  expectedAction: string;
}>;

export type PublicOrderProtectionConfig = Readonly<{
  siteKey: string;
  action: string;
}>;

let cachedBackendConfig: OrderBackendConfig | undefined;
let cachedRateLimitConfig: OrderRateLimitConfig | undefined;
let cachedSessionConfig: OrderSessionConfig | undefined;
let cachedTurnstileConfig: OrderTurnstileConfig | undefined;
let cachedPublicProtectionConfig: PublicOrderProtectionConfig | undefined;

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

function turnstileKey(name: string): string {
  const value = required(name);
  if (value.length < 10 || value.length > 256 || /\s/u.test(value)) {
    throw new Error(`Invalid Turnstile configuration: ${name}`);
  }
  if (TURNSTILE_TEST_KEY_PATTERN.test(value)) {
    throw new Error(`Cloudflare test credentials are not accepted: ${name}`);
  }
  return value;
}

function turnstileAction(): string {
  const value = required("TURNSTILE_EXPECTED_ACTION");
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(value)) {
    throw new Error("TURNSTILE_EXPECTED_ACTION is invalid");
  }
  return value;
}

function turnstileHostname(): string {
  const value = required("TURNSTILE_EXPECTED_HOSTNAME").toLowerCase();
  if (
    value.length > 253 ||
    value.endsWith(".") ||
    !/^[a-z0-9.-]+$/.test(value)
  ) {
    throw new Error("TURNSTILE_EXPECTED_HOSTNAME must be a bare hostname");
  }

  const siteUrl = new URL(required("SITE_URL"));
  if (siteUrl.protocol !== "https:" || siteUrl.hostname.toLowerCase() !== value) {
    throw new Error("TURNSTILE_EXPECTED_HOSTNAME must match the HTTPS SITE_URL");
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

export function getOrderTurnstileConfig(): OrderTurnstileConfig {
  if (cachedTurnstileConfig) return cachedTurnstileConfig;

  cachedTurnstileConfig = Object.freeze({
    secretKey: turnstileKey("TURNSTILE_SECRET_KEY"),
    expectedHostname: turnstileHostname(),
    expectedAction: turnstileAction(),
  });
  return cachedTurnstileConfig;
}

export function getPublicOrderProtectionConfig(): PublicOrderProtectionConfig {
  if (cachedPublicProtectionConfig) return cachedPublicProtectionConfig;

  cachedPublicProtectionConfig = Object.freeze({
    siteKey: turnstileKey("NEXT_PUBLIC_TURNSTILE_SITE_KEY"),
    action: turnstileAction(),
  });
  return cachedPublicProtectionConfig;
}
