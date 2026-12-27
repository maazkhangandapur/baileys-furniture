import {
  MAX_BASKET_LINES,
} from "../basket/model.ts";
import {
  parseBasketValidationRequest,
  type BasketValidationRequest,
} from "../basket/validation-contract.ts";

export const MAX_CHECKOUT_BODY_CHARACTERS = 98_304;

export type GuestCheckoutDetails = Readonly<{
  fullName: string;
  email: string;
  mobile: string;
  addressLine1: string;
  addressLine2: string;
  townCity: string;
  postcode: string;
  deliveryInstructions: string;
}>;

export type CheckoutPreviewRequest = Readonly<{
  lines: BasketValidationRequest["lines"];
  guest: GuestCheckoutDetails;
  delivery: Readonly<{
    floorNumber: number;
    hasSuitableWorkingLift: boolean;
  }>;
  assemblyLineIndexes: readonly number[];
}>;

export class InvalidCheckoutRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidCheckoutRequestError";
  }
}

function invalid(message: string): never {
  throw new InvalidCheckoutRequestError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(
  value: unknown,
  field: string,
  maximum: number,
): string {
  if (typeof value !== "string" || value.length > maximum) {
    invalid(`${field} must be a string of no more than ${maximum} characters.`);
  }
  return value;
}

export function isCheckoutRequestBodyTooLarge(value: string | number): boolean {
  const length = typeof value === "string" ? value.length : value;
  return Number.isFinite(length) && length > MAX_CHECKOUT_BODY_CHARACTERS;
}

export function parseCheckoutPreviewRequest(value: unknown): CheckoutPreviewRequest {
  if (!isRecord(value)) invalid("The checkout request must be a JSON object.");
  const rootFields = new Set([
    "lines",
    "guest",
    "delivery",
    "assemblyLineIndexes",
  ]);
  if (Object.keys(value).some((key) => !rootFields.has(key))) {
    invalid("The checkout request contains an unsupported field.");
  }

  const basket = parseBasketValidationRequest({ lines: value.lines });
  if (!isRecord(value.guest)) invalid("Guest details are required.");
  const guestFields = new Set([
    "fullName",
    "email",
    "mobile",
    "addressLine1",
    "addressLine2",
    "townCity",
    "postcode",
    "deliveryInstructions",
  ]);
  if (Object.keys(value.guest).some((key) => !guestFields.has(key))) {
    invalid("Guest details contain an unsupported field.");
  }
  const guest: GuestCheckoutDetails = {
    fullName: boundedString(value.guest.fullName, "Full name", 100),
    email: boundedString(value.guest.email, "Email", 254),
    mobile: boundedString(value.guest.mobile, "Mobile number", 32),
    addressLine1: boundedString(value.guest.addressLine1, "Address line 1", 200),
    addressLine2: boundedString(value.guest.addressLine2, "Address line 2", 200),
    townCity: boundedString(value.guest.townCity, "Town or city", 100),
    postcode: boundedString(value.guest.postcode, "Postcode", 16),
    deliveryInstructions: boundedString(
      value.guest.deliveryInstructions,
      "Delivery instructions",
      500,
    ),
  };

  if (
    !isRecord(value.delivery) ||
    Object.keys(value.delivery).some(
      (key) => !["floorNumber", "hasSuitableWorkingLift"].includes(key),
    ) ||
    !Number.isSafeInteger(value.delivery.floorNumber) ||
    (value.delivery.floorNumber as number) < 0 ||
    (value.delivery.floorNumber as number) > 50 ||
    typeof value.delivery.hasSuitableWorkingLift !== "boolean"
  ) {
    invalid("Floor and lift details are invalid.");
  }

  if (
    !Array.isArray(value.assemblyLineIndexes) ||
    value.assemblyLineIndexes.length > MAX_BASKET_LINES ||
    value.assemblyLineIndexes.some(
      (index) =>
        !Number.isSafeInteger(index) ||
        (index as number) < 0 ||
        (index as number) >= basket.lines.length,
    ) ||
    new Set(value.assemblyLineIndexes).size !== value.assemblyLineIndexes.length
  ) {
    invalid("Assembly selections must reference unique basket lines.");
  }

  return {
    lines: basket.lines,
    guest,
    delivery: {
      floorNumber: value.delivery.floorNumber as number,
      hasSuitableWorkingLift: value.delivery.hasSuitableWorkingLift,
    },
    assemblyLineIndexes: value.assemblyLineIndexes as number[],
  };
}
