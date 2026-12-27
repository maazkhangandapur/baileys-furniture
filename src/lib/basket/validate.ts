import { resolveProductImageForSelections } from "../catalogue/gallery-sync.ts";
import type { ProductDetail } from "../catalogue/types.ts";
import {
  priceProductConfiguration,
  ProductPricingError,
  type ProductPricingResult,
} from "../pricing/engine.ts";
import { configurationSignature, type BasketCompanionItem } from "./model.ts";
import type {
  BasketValidationLineRequest,
  BasketValidationRequest,
} from "./validation-contract.ts";

export type BasketPaymentState =
  | "empty"
  | "cod_eligible"
  | "advance_payment_only"
  | "not_ready";

export type BasketLineError = Readonly<{ code: string; message: string }>;

export type ValidatedBasketLine = Readonly<{
  index: number;
  valid: boolean;
  product: Readonly<{
    code: string;
    name: string;
    canonicalPath: string;
    section: ProductDetail["product"]["section"];
    collection: string;
    availability: "available" | "out_of_stock";
    codEligible: boolean;
  }> | null;
  imageUrl?: string | null;
  signature: string | null;
  selections: readonly Readonly<{
    groupId: string;
    groupCode: string;
    group: string;
    valueId: string;
    valueKey: string;
    value: string;
    displayOrder: number;
    quantity?: number;
  }>[];
  quote: ProductPricingResult | null;
  errors: readonly BasketLineError[];
}>;

export type BasketValidationResult = Readonly<{
  lines: readonly ValidatedBasketLine[];
  merchandiseSubtotalPence: number | null;
  paymentState: BasketPaymentState;
  readyForCheckout: boolean;
}>;

type ProductLoader = (productCode: string) => Promise<ProductDetail | null>;

function resolvedSelections(
  detail: ProductDetail,
  request: BasketValidationLineRequest,
) {
  const selected = new Set(request.selectedOptionValueIds);
  return detail.options.flatMap((group) =>
    group.values
      .filter((value) => selected.has(value.id))
      .map((value) => ({
        groupId: group.id,
        groupCode: group.option_group_code,
        group: group.group_name ?? group.option_group_code,
        valueId: value.id,
        valueKey: value.value_key,
        value: value.label,
        displayOrder: group.display_order,
        ...(request.optionValueQuantities[value.id]
          ? { quantity: request.optionValueQuantities[value.id] }
          : {}),
      })),
  );
}

function companionsFromQuote(quote: ProductPricingResult): BasketCompanionItem[] {
  return quote.adjustments
    .filter(
      (adjustment) =>
        adjustment.kind === "wardrobe-addon" &&
        adjustment.optionValueId &&
        adjustment.relatedProductId,
    )
    .map((adjustment) => ({
      optionValueId: adjustment.optionValueId as string,
      productId: adjustment.relatedProductId as string,
      quantity: adjustment.quantity,
    }))
    .sort((left, right) => left.optionValueId.localeCompare(right.optionValueId));
}

function companionsMatch(
  submitted: readonly BasketCompanionItem[],
  authoritative: readonly BasketCompanionItem[],
): boolean {
  if (submitted.length !== authoritative.length) return false;
  const sorted = [...submitted].sort((left, right) =>
    left.optionValueId.localeCompare(right.optionValueId),
  );
  return sorted.every(
    (item, index) =>
      item.optionValueId === authoritative[index]?.optionValueId &&
      item.productId === authoritative[index]?.productId &&
      item.quantity === authoritative[index]?.quantity,
  );
}

async function validateLine(
  request: BasketValidationLineRequest,
  index: number,
  loadProduct: ProductLoader,
): Promise<ValidatedBasketLine> {
  let detail: ProductDetail | null;
  try {
    detail = await loadProduct(request.productCode);
  } catch {
    return {
      index,
      valid: false,
      product: null,
      imageUrl: null,
      signature: null,
      selections: [],
      quote: null,
      errors: [
        {
          code: "VALIDATION_UNAVAILABLE",
          message: "This basket line could not be validated at the moment.",
        },
      ],
    };
  }
  if (!detail) {
    return {
      index,
      valid: false,
      product: null,
      imageUrl: null,
      signature: null,
      selections: [],
      quote: null,
      errors: [
        {
          code: "UNKNOWN_PRODUCT",
          message: "This product is no longer available in the public catalogue.",
        },
      ],
    };
  }

  const product = {
    code: detail.product.product_code,
    name: detail.product.name,
    canonicalPath: detail.product.canonical_path,
    section: detail.product.section,
    collection: detail.product.subcategory_collection,
    availability: detail.product.availability,
    codEligible: detail.product.cod_eligible,
  } as const;
  const resolvedImage = resolveProductImageForSelections(
    detail.images ?? [],
    detail.primaryImageUrl ?? null,
    request.selectedOptionValueIds,
  );
  const imageUrl = resolvedImage.url;
  const selections = resolvedSelections(detail, request);
  try {
    const quote = priceProductConfiguration(detail, request);
    const authoritativeCompanions = companionsFromQuote(quote);
    if (
      new Set(authoritativeCompanions.map((item) => item.productId)).size !==
        authoritativeCompanions.length ||
      !companionsMatch(request.companionItems, authoritativeCompanions)
    ) {
      return {
        index,
        valid: false,
        product,
        imageUrl,
        signature: null,
        selections,
        quote: null,
        errors: [
          {
            code: "INVALID_COMPANION_ITEMS",
            message: "The selected companion items do not match this product.",
          },
        ],
      };
    }
    const signature = configurationSignature({
      productCode: request.productCode,
      selectedOptionValueIds: request.selectedOptionValueIds,
      optionValueQuantities: request.optionValueQuantities,
      companionItems: authoritativeCompanions,
    });
    if (detail.product.availability !== "available") {
      return {
        index,
        valid: false,
        product,
        imageUrl,
        signature,
        selections,
        quote: null,
        errors: [
          {
            code: "OUT_OF_STOCK",
            message: "This product is currently unavailable.",
          },
        ],
      };
    }
    return {
      index,
      valid: true,
      product,
      imageUrl,
      signature,
      selections,
      quote,
      errors: [],
    };
  } catch (error) {
    if (error instanceof ProductPricingError) {
      return {
        index,
        valid: false,
        product,
        imageUrl,
        signature: null,
        selections,
        quote: null,
        errors: [{ code: error.code, message: error.message }],
      };
    }
    return {
      index,
      valid: false,
      product,
      imageUrl,
      signature: null,
      selections,
      quote: null,
      errors: [
        {
          code: "VALIDATION_UNAVAILABLE",
          message: "This basket line could not be validated at the moment.",
        },
      ],
    };
  }
}

export async function validateBasketAgainstCatalogue(
  request: BasketValidationRequest,
  loadProduct: ProductLoader,
): Promise<BasketValidationResult> {
  const lines = await Promise.all(
    request.lines.map((line, index) => validateLine(line, index, loadProduct)),
  );
  if (lines.length === 0) {
    return {
      lines,
      merchandiseSubtotalPence: 0,
      paymentState: "empty",
      readyForCheckout: false,
    };
  }
  if (lines.some((line) => !line.valid || !line.quote || !line.product)) {
    return {
      lines,
      merchandiseSubtotalPence: null,
      paymentState: "not_ready",
      readyForCheckout: false,
    };
  }
  let merchandiseSubtotalPence = 0;
  for (const line of lines) {
    const next = merchandiseSubtotalPence + line.quote!.merchandiseSubtotalPence;
    if (!Number.isSafeInteger(next)) {
      return {
        lines: lines.map((item) => ({
          ...item,
          valid: false,
          quote: null,
          errors: [
            ...item.errors,
            { code: "TOTAL_OVERFLOW", message: "The basket total is too large." },
          ],
        })),
        merchandiseSubtotalPence: null,
        paymentState: "not_ready",
        readyForCheckout: false,
      };
    }
    merchandiseSubtotalPence = next;
  }
  const paymentState = lines.every((line) => line.product!.codEligible)
    ? "cod_eligible"
    : "advance_payment_only";
  return {
    lines,
    merchandiseSubtotalPence,
    paymentState,
    readyForCheckout: true,
  };
}
