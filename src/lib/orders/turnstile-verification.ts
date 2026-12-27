const TURNSTILE_SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_CHALLENGE_AGE_MILLISECONDS = 5 * 60 * 1000;
const MAX_CLOCK_SKEW_MILLISECONDS = 30 * 1000;

export type TurnstileVerificationResult =
  | Readonly<{ status: "valid" }>
  | Readonly<{ status: "invalid" }>
  | Readonly<{ status: "unavailable" }>;

export type TurnstileVerificationConfig = Readonly<{
  secretKey: string;
  expectedHostname: string;
  expectedAction: string;
}>;

type TurnstileSiteverifyPayload = Readonly<{
  success?: unknown;
  challenge_ts?: unknown;
  hostname?: unknown;
  action?: unknown;
  "error-codes"?: unknown;
}>;

type TurnstileVerificationDependencies = Readonly<{
  fetch: typeof fetch;
  now: () => number;
  timeoutMilliseconds: number;
}>;

const defaultDependencies: TurnstileVerificationDependencies = {
  fetch,
  now: Date.now,
  timeoutMilliseconds: 8_000,
};

function providerConfigurationFailure(payload: TurnstileSiteverifyPayload): boolean {
  if (!Array.isArray(payload["error-codes"])) return false;
  return payload["error-codes"].some(
    (code) =>
      code === "missing-input-secret" ||
      code === "invalid-input-secret" ||
      code === "internal-error",
  );
}

function validChallengeTimestamp(value: unknown, now: number): boolean {
  if (typeof value !== "string") return false;
  const challengeTime = Date.parse(value);
  if (!Number.isFinite(challengeTime)) return false;
  const age = now - challengeTime;
  return (
    age >= -MAX_CLOCK_SKEW_MILLISECONDS &&
    age <= MAX_CHALLENGE_AGE_MILLISECONDS
  );
}

export async function verifyTurnstileToken(
  token: string,
  config: TurnstileVerificationConfig,
  dependencies: Partial<TurnstileVerificationDependencies> = {},
): Promise<TurnstileVerificationResult> {
  const runtime = { ...defaultDependencies, ...dependencies };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), runtime.timeoutMilliseconds);

  try {
    const body = new URLSearchParams({
      secret: config.secretKey,
      response: token,
    });
    const response = await runtime.fetch(TURNSTILE_SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return { status: "unavailable" };

    let payload: TurnstileSiteverifyPayload;
    try {
      payload = (await response.json()) as TurnstileSiteverifyPayload;
    } catch {
      return { status: "unavailable" };
    }

    if (payload.success !== true) {
      return providerConfigurationFailure(payload)
        ? { status: "unavailable" }
        : { status: "invalid" };
    }
    if (
      payload.hostname !== config.expectedHostname ||
      payload.action !== config.expectedAction ||
      !validChallengeTimestamp(payload.challenge_ts, runtime.now())
    ) {
      return { status: "invalid" };
    }
    return { status: "valid" };
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timeout);
  }
}

export { TURNSTILE_SITEVERIFY_URL };
