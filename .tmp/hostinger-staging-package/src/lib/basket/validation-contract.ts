import {
  MAX_BASKET_LINES,
  MAX_BASKET_QUANTITY,
  MAX_BASKET_SELECTIONS,
  type BasketCompanionItem,
} from "./model.ts";

const PRODUCT_CODE_PATTERN = /^BF-P[0-9]{3}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_BASKET_BODY_CHARACTERS = 65_536;

export function isBasketRequestBodyTooLarge(
  value: string | number,
): boolean {
  const length = typeof value === "string" ? value.length : value;
  return Number.isFinite(length) && length > MAX_BASKET_BODY_CHARACTERS;
}

export type BasketValidationLineRequest = Readonly<{
  productCode: string;
  selectedOptionValueIds: readonly string[];
  optionValueQuantities: Readonly<Record<string, number>>;
  quantity: number;
  companionItems: readonly BasketCompanionItem[];
}>;

export type BasketValidationRequest = Readonly<{
  lines: readonly BasketValidationLineRequest[];
}>;

export class InvalidBasketRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidBasketRequestError";
  }
}

function invalid(message: string): never {
  throw new InvalidBasketRequestError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isQuantity(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) &&
    (value as number) >= 1 &&
    (value as number) <= MAX_BASKET_QUANTITY
  );
}

function parseLine(value: unknown): BasketValidationLineRequest {
  if (!isRecord(value)) invalid("Every basket line must be a JSON object.");
  const allowed = new Set([
    "productCode",
    "selectedOptionValueIds",
    "optionValueQuantities",
    "quantity",
    "companionItems",
  ]);
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    invalid("A basket line contains an unsupported field.");
  }
  if (
    typeof value.productCode !== "string" ||
    !PRODUCT_CODE_PATTERN.test(value.productCode)
  ) {
    invalid("Every basket line requires a valid product code.");
  }
  if (
    !Array.isArray(value.selectedOptionValueIds) ||
    value.selectedOptionValueIds.length > MAX_BASKET_SELECTIONS ||
    !value.selectedOptionValueIds.every(
      (id): id is string => typeof id === "string" && UUID_PATTERN.test(id),
    )
  ) {
    invalid("Basket option selections must be a bounded list of identifiers.");
  }
  if (!isQuantity(value.quantity)) {
    invalid("Basket quantities must be integers between 1 and 99.");
  }
  if (!isRecord(value.optionValueQuantities)) {
    invalid("Independent option quantities must be a JSON object.");
  }
  const optionValueQuantities = value.optionValueQuantities;
  const selected = new Set(value.selectedOptionValueIds);
  const quantityEntries = Object.entries(optionValueQuantities);
  if (
    quantityEntries.length > MAX_BASKET_SELECTIONS ||
    quantityEntries.some(
      ([id, quantity]) =>
        !UUID_PATTERN.test(id) || !selected.has(id) || !isQuantity(quantity),
    )
  ) {
    invalid("Independent option quantities are invalid.");
  }
  if (
    !Array.isArray(value.companionItems) ||
    value.companionItems.length > MAX_BASKET_SELECTIONS
  ) {
    invalid("Companion items must be a bounded list.");
  }
  const optionIds = new Set<string>();
  const productIds = new Set<string>();
  const companionItems = value.companionItems.map((item) => {
    if (
      !isRecord(item) ||
      Object.keys(item).some(
        (key) => !["optionValueId", "productId", "quantity"].includes(key),
      ) ||
      typeof item.optionValueId !== "string" ||
      !UUID_PATTERN.test(item.optionValueId) ||
      typeof item.productId !== "string" ||
      !UUID_PATTERN.test(item.productId) ||
      !selected.has(item.optionValueId) ||
      !isQuantity(item.quantity) ||
      optionValueQuantities[item.optionValueId] !== item.quantity ||
      optionIds.has(item.optionValueId) ||
      productIds.has(item.productId)
    ) {
      invalid("Companion items contain duplicate or conflicting identifiers.");
    }
    optionIds.add(item.optionValueId);
    productIds.add(item.productId);
    return {
      optionValueId: item.optionValueId,
      productId: item.productId,
      quantity: item.quantity,
    };
  });
  return {
    productCode: value.productCode,
    selectedOptionValueIds: value.selectedOptionValueIds,
    optionValueQuantities: Object.fromEntries(quantityEntries) as Record<
      string,
      number
    >,
    quantity: value.quantity,
    companionItems,
  };
}

export function parseBasketValidationRequest(
  value: unknown,
): BasketValidationRequest {
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => key !== "lines") ||
    !Array.isArray(value.lines) ||
    value.lines.length > MAX_BASKET_LINES
  ) {
    invalid(`A basket request may contain up to ${MAX_BASKET_LINES} lines.`);
  }
  return { lines: value.lines.map(parseLine) };
}
