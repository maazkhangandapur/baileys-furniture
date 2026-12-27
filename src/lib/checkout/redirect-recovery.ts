import type { BasketValidationLineRequest } from "../basket/validation-contract.ts";
import type { GuestCheckoutDetails } from "./contract.ts";

export const CHECKOUT_3DS_DRAFT_STORAGE_KEY =
  "baileys-furniture:checkout-3ds-draft:v1";

export const CHECKOUT_3DS_DRAFT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STRIPE_PI_PATTERN = /^pi_[a-zA-Z0-9]+$/;

export type CheckoutRedirectDraft = Readonly<{
  lines: readonly BasketValidationLineRequest[];
  guest: GuestCheckoutDetails;
  floorNumber: number;
  hasSuitableWorkingLift: boolean;
  assemblyLineIndexes: readonly number[];
  idempotencyKey: string;
  savedAt: number;
}>;

export type StripeRedirectParams = Readonly<{
  paymentIntentId: string;
  redirectStatus: string;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function serializeCheckoutRedirectDraft(
  draft: CheckoutRedirectDraft,
): string {
  return JSON.stringify(draft);
}

export function parseCheckoutRedirectDraft(
  raw: string | null | undefined,
  now = Date.now(),
): CheckoutRedirectDraft | null {
  if (!raw || typeof raw !== "string") return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;
  if (
    typeof parsed.savedAt !== "number" ||
    !Number.isFinite(parsed.savedAt) ||
    now - parsed.savedAt > CHECKOUT_3DS_DRAFT_MAX_AGE_MS ||
    parsed.savedAt > now + 60_000
  ) {
    return null;
  }

  if (
    typeof parsed.idempotencyKey !== "string" ||
    !UUID_V4_PATTERN.test(parsed.idempotencyKey)
  ) {
    return null;
  }

  if (!Array.isArray(parsed.lines) || parsed.lines.length === 0) {
    return null;
  }

  if (!isRecord(parsed.guest)) return null;
  const requiredGuestFields = [
    "fullName",
    "email",
    "mobile",
    "addressLine1",
    "addressLine2",
    "townCity",
    "postcode",
    "deliveryInstructions",
  ] as const;

  for (const field of requiredGuestFields) {
    if (typeof parsed.guest[field] !== "string") {
      return null;
    }
  }

  if (
    typeof parsed.floorNumber !== "number" ||
    !Number.isSafeInteger(parsed.floorNumber) ||
    parsed.floorNumber < 0 ||
    parsed.floorNumber > 50 ||
    typeof parsed.hasSuitableWorkingLift !== "boolean"
  ) {
    return null;
  }

  if (
    !Array.isArray(parsed.assemblyLineIndexes) ||
    parsed.assemblyLineIndexes.some(
      (idx) => !Number.isSafeInteger(idx) || (idx as number) < 0,
    )
  ) {
    return null;
  }

  return {
    lines: parsed.lines as readonly BasketValidationLineRequest[],
    guest: parsed.guest as GuestCheckoutDetails,
    floorNumber: parsed.floorNumber,
    hasSuitableWorkingLift: parsed.hasSuitableWorkingLift,
    assemblyLineIndexes: parsed.assemblyLineIndexes as readonly number[],
    idempotencyKey: parsed.idempotencyKey.toLowerCase(),
    savedAt: parsed.savedAt,
  };
}

export function parseStripeRedirectParams(
  search: string,
): StripeRedirectParams | null {
  const params = new URLSearchParams(search);
  const paymentIntentId = params.get("payment_intent")?.trim() ?? "";
  const redirectStatus = params.get("redirect_status")?.trim() ?? "";

  if (!STRIPE_PI_PATTERN.test(paymentIntentId) || !redirectStatus) {
    return null;
  }

  return {
    paymentIntentId,
    redirectStatus,
  };
}

export function saveCheckoutRedirectDraft(draft: CheckoutRedirectDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      CHECKOUT_3DS_DRAFT_STORAGE_KEY,
      serializeCheckoutRedirectDraft(draft),
    );
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadCheckoutRedirectDraft(): CheckoutRedirectDraft | null {
  if (typeof window === "undefined") return null;
  try {
    return parseCheckoutRedirectDraft(
      window.sessionStorage.getItem(CHECKOUT_3DS_DRAFT_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

export function clearCheckoutRedirectDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CHECKOUT_3DS_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
