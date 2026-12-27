export const BASKET_STORAGE_VERSION = 1 as const;
export const BASKET_STORAGE_KEY = "baileys-furniture:guest-basket:v1";
export const MAX_BASKET_LINES = 25;
export const MAX_BASKET_QUANTITY = 99;
export const MAX_BASKET_SELECTIONS = 64;

const PRODUCT_CODE_PATTERN = /^BF-P[0-9]{3}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type BasketCompanionItem = Readonly<{
  optionValueId: string;
  productId: string;
  quantity: number;
}>;

export type BasketSelectionSnapshot = Readonly<{
  group: string;
  value: string;
  quantity?: number;
}>;

export type BasketDisplaySnapshot = Readonly<{
  productName: string;
  canonicalPath: string;
  selections: readonly BasketSelectionSnapshot[];
  imageUrl?: string | null;
}>;

export type BasketLine = Readonly<{
  signature: string;
  productCode: string;
  selectedOptionValueIds: readonly string[];
  optionValueQuantities: Readonly<Record<string, number>>;
  quantity: number;
  companionItems: readonly BasketCompanionItem[];
  snapshot?: BasketDisplaySnapshot;
}>;

export type StoredBasket = Readonly<{
  version: typeof BASKET_STORAGE_VERSION;
  lines: readonly BasketLine[];
}>;

export type BasketLineInput = Omit<BasketLine, "signature" | "quantity"> &
  Readonly<{ quantity?: number }>;

export class BasketModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BasketModelError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedQuantity(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) &&
    (value as number) >= 1 &&
    (value as number) <= MAX_BASKET_QUANTITY
  );
}

function normalizeQuantities(
  selectedIds: readonly string[],
  value: Readonly<Record<string, number>>,
): Record<string, number> {
  const selected = new Set(selectedIds);
  const entries = Object.entries(value);
  if (
    entries.length > MAX_BASKET_SELECTIONS ||
    entries.some(
      ([id, quantity]) =>
        !UUID_PATTERN.test(id) ||
        !selected.has(id) ||
        !isBoundedQuantity(quantity),
    )
  ) {
    throw new BasketModelError("The basket contains invalid option quantities.");
  }
  return Object.fromEntries(entries.sort(([left], [right]) => left.localeCompare(right)));
}

function normalizeCompanions(
  selectedIds: readonly string[],
  quantities: Readonly<Record<string, number>>,
  value: readonly BasketCompanionItem[],
): BasketCompanionItem[] {
  if (value.length > MAX_BASKET_SELECTIONS) {
    throw new BasketModelError("The basket contains too many companion items.");
  }
  const selected = new Set(selectedIds);
  const optionIds = new Set<string>();
  const productIds = new Set<string>();
  const normalized = value.map((item) => {
    if (
      !UUID_PATTERN.test(item.optionValueId) ||
      !UUID_PATTERN.test(item.productId) ||
      !selected.has(item.optionValueId) ||
      !isBoundedQuantity(item.quantity) ||
      quantities[item.optionValueId] !== item.quantity ||
      optionIds.has(item.optionValueId) ||
      productIds.has(item.productId)
    ) {
      throw new BasketModelError("The basket contains an invalid companion item.");
    }
    optionIds.add(item.optionValueId);
    productIds.add(item.productId);
    return { ...item };
  });
  return normalized.sort((left, right) =>
    left.optionValueId.localeCompare(right.optionValueId),
  );
}

function normalizeSnapshot(value: BasketDisplaySnapshot | undefined) {
  if (value === undefined) return undefined;
  if (
    typeof value.productName !== "string" ||
    value.productName.length < 1 ||
    value.productName.length > 200 ||
    typeof value.canonicalPath !== "string" ||
    !/^\/products\/[a-z0-9-]+\/$/.test(value.canonicalPath) ||
    !Array.isArray(value.selections) ||
    value.selections.length > MAX_BASKET_SELECTIONS
  ) {
    throw new BasketModelError("The basket display snapshot is invalid.");
  }
  const selections = value.selections.map((selection) => {
    if (
      typeof selection.group !== "string" ||
      selection.group.length < 1 ||
      selection.group.length > 100 ||
      typeof selection.value !== "string" ||
      selection.value.length < 1 ||
      selection.value.length > 200 ||
      (selection.quantity !== undefined &&
        !isBoundedQuantity(selection.quantity))
    ) {
      throw new BasketModelError("The basket display snapshot is invalid.");
    }
    return { ...selection };
  });
  if (
    value.imageUrl !== undefined &&
    value.imageUrl !== null &&
    (typeof value.imageUrl !== "string" ||
      value.imageUrl.length > 1024 ||
      (!/^https?:\/\//i.test(value.imageUrl) && !value.imageUrl.startsWith("/")))
  ) {
    throw new BasketModelError("The basket display snapshot is invalid.");
  }
  return {
    ...value,
    selections,
    ...(value.imageUrl !== undefined ? { imageUrl: value.imageUrl } : {}),
  };
}

export function configurationSignature(input: Readonly<{
  productCode: string;
  selectedOptionValueIds: readonly string[];
  optionValueQuantities?: Readonly<Record<string, number>>;
  companionItems?: readonly BasketCompanionItem[];
}>): string {
  const selected = [...input.selectedOptionValueIds].sort();
  const quantities = Object.entries(input.optionValueQuantities ?? {}).sort(
    ([left], [right]) => left.localeCompare(right),
  );
  const companions = [...(input.companionItems ?? [])]
    .map((item) => [item.optionValueId, item.productId, item.quantity] as const)
    .sort(([left], [right]) => left.localeCompare(right));
  return JSON.stringify([BASKET_STORAGE_VERSION, input.productCode, selected, quantities, companions]);
}

export function createBasketLine(input: BasketLineInput): BasketLine {
  if (!PRODUCT_CODE_PATTERN.test(input.productCode)) {
    throw new BasketModelError("The product identifier is invalid.");
  }
  if (
    !Array.isArray(input.selectedOptionValueIds) ||
    input.selectedOptionValueIds.length > MAX_BASKET_SELECTIONS ||
    input.selectedOptionValueIds.some((id) => !UUID_PATTERN.test(id)) ||
    new Set(input.selectedOptionValueIds).size !== input.selectedOptionValueIds.length
  ) {
    throw new BasketModelError("The selected options are invalid.");
  }
  const quantity = input.quantity ?? 1;
  if (!isBoundedQuantity(quantity)) {
    throw new BasketModelError("Quantity must be between 1 and 99.");
  }
  const selectedOptionValueIds = [...input.selectedOptionValueIds].sort();
  const optionValueQuantities = normalizeQuantities(
    selectedOptionValueIds,
    input.optionValueQuantities,
  );
  const companionItems = normalizeCompanions(
    selectedOptionValueIds,
    optionValueQuantities,
    input.companionItems,
  );
  const snapshot = normalizeSnapshot(input.snapshot);
  const signature = configurationSignature({
    productCode: input.productCode,
    selectedOptionValueIds,
    optionValueQuantities,
    companionItems,
  });
  return {
    signature,
    productCode: input.productCode,
    selectedOptionValueIds,
    optionValueQuantities,
    quantity,
    companionItems,
    ...(snapshot ? { snapshot } : {}),
  };
}

export function emptyBasket(): StoredBasket {
  return { version: BASKET_STORAGE_VERSION, lines: [] };
}

export function addBasketLine(
  basket: StoredBasket,
  input: BasketLineInput,
): StoredBasket {
  const incoming = createBasketLine(input);
  const index = basket.lines.findIndex(
    (line) => line.signature === incoming.signature,
  );
  if (index < 0) {
    if (basket.lines.length >= MAX_BASKET_LINES) {
      throw new BasketModelError(`A basket can contain at most ${MAX_BASKET_LINES} lines.`);
    }
    return { ...basket, lines: [...basket.lines, incoming] };
  }
  const current = basket.lines[index];
  const quantity = current.quantity + incoming.quantity;
  if (quantity > MAX_BASKET_QUANTITY) {
    throw new BasketModelError("This configuration has reached the maximum quantity.");
  }
  return {
    ...basket,
    lines: basket.lines.map((line, lineIndex) =>
      lineIndex === index
        ? { ...line, quantity, snapshot: incoming.snapshot ?? line.snapshot }
        : line,
    ),
  };
}

export function updateBasketLineQuantity(
  basket: StoredBasket,
  signature: string,
  quantity: number,
): StoredBasket {
  if (!isBoundedQuantity(quantity)) {
    throw new BasketModelError("Quantity must be between 1 and 99.");
  }
  if (!basket.lines.some((line) => line.signature === signature)) return basket;
  return {
    ...basket,
    lines: basket.lines.map((line) =>
      line.signature === signature ? { ...line, quantity } : line,
    ),
  };
}

export function removeBasketLine(
  basket: StoredBasket,
  signature: string,
): StoredBasket {
  return {
    ...basket,
    lines: basket.lines.filter((line) => line.signature !== signature),
  };
}

export function basketItemCount(basket: StoredBasket): number {
  return basket.lines.reduce(
    (total, line) =>
      total +
      line.quantity +
      line.companionItems.reduce((subtotal, item) => subtotal + item.quantity, 0),
    0,
  );
}

export function parseStoredBasket(value: unknown): StoredBasket {
  if (
    !isRecord(value) ||
    value.version !== BASKET_STORAGE_VERSION ||
    !Array.isArray(value.lines) ||
    value.lines.length > MAX_BASKET_LINES
  ) {
    throw new BasketModelError("The stored basket format is invalid or outdated.");
  }
  const lines = value.lines.map((rawLine) => {
    if (!isRecord(rawLine)) {
      throw new BasketModelError("The stored basket contains an invalid line.");
    }
    const allowed = new Set([
      "signature",
      "productCode",
      "selectedOptionValueIds",
      "optionValueQuantities",
      "quantity",
      "companionItems",
      "snapshot",
    ]);
    if (Object.keys(rawLine).some((key) => !allowed.has(key))) {
      throw new BasketModelError("The stored basket contains unsupported data.");
    }
    if (
      typeof rawLine.productCode !== "string" ||
      !Array.isArray(rawLine.selectedOptionValueIds) ||
      !isRecord(rawLine.optionValueQuantities) ||
      !Array.isArray(rawLine.companionItems) ||
      typeof rawLine.signature !== "string"
    ) {
      throw new BasketModelError("The stored basket contains an invalid line.");
    }
    const line = createBasketLine({
      productCode: rawLine.productCode,
      selectedOptionValueIds: rawLine.selectedOptionValueIds as string[],
      optionValueQuantities: rawLine.optionValueQuantities as Record<string, number>,
      quantity: rawLine.quantity as number,
      companionItems: rawLine.companionItems as BasketCompanionItem[],
      snapshot: rawLine.snapshot as BasketDisplaySnapshot | undefined,
    });
    if (rawLine.signature !== line.signature) {
      throw new BasketModelError("The stored basket signature is invalid.");
    }
    return line;
  });
  if (new Set(lines.map((line) => line.signature)).size !== lines.length) {
    throw new BasketModelError("The stored basket contains duplicate lines.");
  }
  return { version: BASKET_STORAGE_VERSION, lines };
}

export function parseStoredBasketJson(raw: string | null): StoredBasket {
  if (!raw) return emptyBasket();
  try {
    return parseStoredBasket(JSON.parse(raw));
  } catch {
    return emptyBasket();
  }
}
