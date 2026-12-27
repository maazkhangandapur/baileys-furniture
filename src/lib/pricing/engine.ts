import type { ProductDetail, ProductOptionWithValues } from "../catalogue/types";
import type {
  BedAddonGroup,
  BedAddonRow,
  PriceKey,
  ProductOptionValueRow,
} from "../../types/database";
import {
  isProductOptionValueAllowed,
  isSharedBedAddonApplicableToProduct,
} from "./shared-addon-applicability.ts";

export type ProductPricingErrorCode =
  | "INVALID_PRODUCT_IDENTIFIER"
  | "UNKNOWN_PRODUCT"
  | "PRODUCT_MISMATCH"
  | "INVALID_QUANTITY"
  | "DUPLICATE_SELECTION"
  | "UNKNOWN_SELECTION"
  | "MISSING_REQUIRED_SELECTION"
  | "TOO_MANY_SELECTIONS"
  | "INCOMPATIBLE_SELECTION"
  | "UNSUPPORTED_COMBINATION"
  | "MISSING_BASE_PRICE"
  | "AMBIGUOUS_BASE_PRICE"
  | "MISSING_MATERIAL_ADJUSTMENT"
  | "AMBIGUOUS_MATERIAL_ADJUSTMENT"
  | "MISSING_ADDON_PRICE"
  | "AMBIGUOUS_ADDON_PRICE"
  | "INVALID_CATALOGUE_DATA"
  | "TOTAL_OVERFLOW";

type ErrorContext = Readonly<Record<string, string | number>>;

export class ProductPricingError extends Error {
  readonly code: ProductPricingErrorCode;
  readonly context: ErrorContext;

  constructor(
    code: ProductPricingErrorCode,
    message: string,
    context: ErrorContext = {},
  ) {
    super(message);
    this.name = "ProductPricingError";
    this.code = code;
    this.context = context;
  }
}

export type ProductPricingRequest = Readonly<{
  productCode: string;
  selectedOptionValueIds: readonly string[];
  optionValueQuantities?: Readonly<Record<string, number>>;
  quantity: number;
}>;

export type ConfigurationSelectionMode = "single" | "multiple";

export type ConfigurationValuePriceStatus =
  | "base-price"
  | "included"
  | "material-adjustment"
  | "resolved-surcharge"
  | "missing-product-mapping";

export type ConfigurationDependency = Readonly<{
  groupCode: string;
  allowedValueKeys: readonly string[];
}>;

export type ProductConfigurationValue = Readonly<{
  id: string;
  key: string;
  label: string;
  displayOrder: number;
  priceStatus: ConfigurationValuePriceStatus;
  dependencies: readonly ConfigurationDependency[];
}>;

export type ProductConfigurationGroup = Readonly<{
  id: string;
  code: string;
  name: string;
  kind: "VARIANT" | "ADDON";
  displayOrder: number;
  required: boolean;
  selectionMode: ConfigurationSelectionMode;
  quantityMode: "product-unit" | "independent";
  values: readonly ProductConfigurationValue[];
}>;

export type ProductConfigurationModel = Readonly<{
  product: Readonly<{
    id: string;
    code: string;
    name: string;
    pricingBasis: "Base price" | "Size-based" | "Set-size based";
    availability: "available" | "out_of_stock";
    currencyCode: "GBP";
  }>;
  groups: readonly ProductConfigurationGroup[];
  includedComponents: readonly Readonly<{
    code: string;
    component: string;
  }>[];
}>;

export type PricingAdjustment = Readonly<{
  kind: "material-adjustment" | "bed-addon" | "wardrobe-addon";
  sourceCode: string;
  label: string;
  amountPence: number;
  quantity: number;
  totalPence: number;
  scope: "product-unit" | "independent";
  optionValueId?: string;
  relatedProductId?: string;
}>;

export type ProductPricingResult = Readonly<{
  productId: string;
  productCode: string;
  currencyCode: "GBP";
  selectedOptionValueIds: readonly string[];
  basePrice: Readonly<{
    sourceCode: string;
    key: PriceKey;
    label: string;
    amountPence: number;
  }>;
  adjustments: readonly PricingAdjustment[];
  includedComponents: readonly string[];
  merchandiseUnitTotalPence: number;
  quantity: number;
  configuredProductSubtotalPence: number;
  independentAddonsSubtotalPence: number;
  merchandiseSubtotalPence: number;
}>;

const PRODUCT_CODE_PATTERN = /^BF-P[0-9]{3}$/;
const MULTI_SELECT_GROUP = "Matching Bedroom Furniture";

const BED_ADDON_GROUP_BY_OPTION_NAME: Readonly<
  Partial<Record<string, BedAddonGroup>>
> = {
  "Bunk Mattress Package": "Bunk Mattress Package",
  "Divan Storage": "Divan Storage Upgrade",
  Headboard: "Divan Headboard",
  Mattress: "Standard Mattress Add-on",
  Storage: "Luxury Ottoman Storage",
};

function pricingError(
  code: ProductPricingErrorCode,
  message: string,
  context: ErrorContext = {},
): never {
  throw new ProductPricingError(code, message, context);
}

function normalizedKey(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function isNeutralChoice(value: ProductOptionValueRow): boolean {
  return value.value_key.startsWith("no_");
}

function assertMoney(
  amountPence: number,
  sourceCode: string,
  productCode: string,
): void {
  if (!Number.isSafeInteger(amountPence) || amountPence < 0) {
    pricingError(
      "INVALID_CATALOGUE_DATA",
      "Catalogue money must be a non-negative integer number of pence.",
      { productCode, sourceCode },
    );
  }
}

function safeAdd(
  left: number,
  right: number,
  productCode: string,
): number {
  const result = left + right;
  if (!Number.isSafeInteger(result)) {
    pricingError("TOTAL_OVERFLOW", "The merchandise total is too large.", {
      productCode,
    });
  }
  return result;
}

function safeMultiply(
  value: number,
  quantity: number,
  productCode: string,
): number {
  const result = value * quantity;
  if (!Number.isSafeInteger(result)) {
    pricingError("TOTAL_OVERFLOW", "The merchandise subtotal is too large.", {
      productCode,
    });
  }
  return result;
}

function assertCatalogueIntegrity(detail: ProductDetail): void {
  const { product } = detail;

  for (const group of detail.options) {
    if (group.product_id !== product.id) {
      pricingError(
        "INVALID_CATALOGUE_DATA",
        "An option group belongs to a different product.",
        { productCode: product.product_code, groupCode: group.option_group_code },
      );
    }
    for (const value of group.values) {
      if (value.option_group_id !== group.id || !value.is_active) {
        pricingError(
          "INVALID_CATALOGUE_DATA",
          "An option value is inactive or belongs to a different group.",
          { productCode: product.product_code, valueId: value.id },
        );
      }
    }
  }

  for (const price of detail.prices) {
    if (price.product_id !== product.id || price.currency_code !== "GBP") {
      pricingError(
        "INVALID_CATALOGUE_DATA",
        "A base price belongs to a different product or currency.",
        { productCode: product.product_code, sourceCode: price.price_code },
      );
    }
    assertMoney(price.price_pence, price.price_code, product.product_code);
  }

  for (const adjustment of detail.materialPriceAdjustments) {
    if (
      adjustment.product_id !== product.id ||
      adjustment.currency_code !== "GBP"
    ) {
      pricingError(
        "INVALID_CATALOGUE_DATA",
        "A material adjustment belongs to a different product or currency.",
        { productCode: product.product_code, sourceCode: adjustment.adjustment_code },
      );
    }
    assertMoney(
      adjustment.adjustment_pence,
      adjustment.adjustment_code,
      product.product_code,
    );
  }

  for (const addon of detail.applicableBedAddons) {
    const isExactProductAddon = addon.target_product_id === product.id;
    const isReviewedSharedAddon = isSharedBedAddonApplicableToProduct(
      product.product_code,
      addon,
    );
    if (
      (!isExactProductAddon && !isReviewedSharedAddon) ||
      addon.currency_code !== "GBP"
    ) {
      pricingError(
        "INVALID_CATALOGUE_DATA",
        "A bed add-on is neither targeted to this product nor allowed by the reviewed shared policy.",
        { productCode: product.product_code, sourceCode: addon.addon_price_code },
      );
    }
    assertMoney(addon.price_pence, addon.addon_price_code, product.product_code);
  }

  for (const addon of detail.wardrobeAddons) {
    if (
      addon.complete_set_product_id !== product.id ||
      addon.currency_code !== "GBP"
    ) {
      pricingError(
        "INVALID_CATALOGUE_DATA",
        "A wardrobe add-on belongs to a different complete set or currency.",
        { productCode: product.product_code, sourceCode: addon.wardrobe_addon_code },
      );
    }
    assertMoney(
      addon.addon_price_pence,
      addon.wardrobe_addon_code,
      product.product_code,
    );
  }

  for (const component of detail.fixedComponents) {
    if (component.product_id !== product.id) {
      pricingError(
        "INVALID_CATALOGUE_DATA",
        "An included component belongs to a different product.",
        { productCode: product.product_code, sourceCode: component.fixed_component_code },
      );
    }
  }
}

function groupByName(
  detail: ProductDetail,
  name: string,
): ProductOptionWithValues | undefined {
  return detail.options.find((group) => group.group_name === name);
}

function selectionForGroup(
  selectionsByGroup: ReadonlyMap<string, ProductOptionValueRow[]>,
  group: ProductOptionWithValues | undefined,
): ProductOptionValueRow | undefined {
  if (!group) return undefined;
  return selectionsByGroup.get(group.id)?.[0];
}

function bedAddonValueKey(addon: BedAddonRow): string {
  return normalizedKey(
    [addon.option_name, addon.option_detail].filter(Boolean).join(" "),
  );
}

function matchingBedAddons(
  detail: ProductDetail,
  group: ProductOptionWithValues,
  value: ProductOptionValueRow,
  selectedSizeLabel?: string,
): BedAddonRow[] {
  if (!group.group_name) return [];
  const expectedGroup = BED_ADDON_GROUP_BY_OPTION_NAME[group.group_name];
  if (!expectedGroup) return [];

  return detail.applicableBedAddons.filter(
    (addon) =>
      addon.addon_group === expectedGroup &&
      bedAddonValueKey(addon) === value.value_key &&
      (selectedSizeLabel === undefined ||
        addon.size === null ||
        addon.size === selectedSizeLabel),
  );
}

function matchingWardrobeAddons(
  detail: ProductDetail,
  value: ProductOptionValueRow,
) {
  return detail.wardrobeAddons.filter(
    (addon) => normalizedKey(addon.addon_item) === value.value_key,
  );
}

function configurationPriceStatus(
  detail: ProductDetail,
  group: ProductOptionWithValues,
  value: ProductOptionValueRow,
): ConfigurationValuePriceStatus {
  if (group.group_name === "Size" || group.group_name === "Chair Count") {
    return "base-price";
  }
  if (group.group_name === "Material") return "material-adjustment";
  if (group.group_name === MULTI_SELECT_GROUP) {
    return matchingWardrobeAddons(detail, value).length === 1
      ? "resolved-surcharge"
      : "missing-product-mapping";
  }
  if (group.group_name && BED_ADDON_GROUP_BY_OPTION_NAME[group.group_name]) {
    const expectedGroup = BED_ADDON_GROUP_BY_OPTION_NAME[group.group_name];
    const matches = detail.applicableBedAddons.filter(
      (addon) =>
        addon.addon_group === expectedGroup &&
        bedAddonValueKey(addon) === value.value_key,
    );
    if (matches.length > 0) return "resolved-surcharge";
    return isNeutralChoice(value) ? "included" : "missing-product-mapping";
  }
  return "included";
}

function configurationDependencies(
  detail: ProductDetail,
  group: ProductOptionWithValues,
  value: ProductOptionValueRow,
): ConfigurationDependency[] {
  const dependencies: ConfigurationDependency[] = [];

  if (group.group_name === "Material-linked Colour") {
    const materialGroup = groupByName(detail, "Material");
    const material = materialGroup?.values.find((candidate) =>
      value.value_key.startsWith(`${candidate.value_key}_`),
    );
    if (materialGroup && material) {
      dependencies.push({
        groupCode: materialGroup.option_group_code,
        allowedValueKeys: [material.value_key],
      });
    }
  }

  if (group.group_name && BED_ADDON_GROUP_BY_OPTION_NAME[group.group_name]) {
    const sizeGroup = groupByName(detail, "Size");
    const sizedMatches = matchingBedAddons(detail, group, value).filter(
      (addon) => addon.size !== null,
    );
    if (sizeGroup && sizedMatches.length > 0) {
      const allowedLabels = new Set<string>(
        sizedMatches
          .map((addon) => addon.size)
          .filter((size) => size !== null),
      );
      const allowedValueKeys = sizeGroup.values
        .filter(
          (candidate) =>
            isProductOptionValueAllowed(
              detail.product.product_code,
              sizeGroup.group_name,
              candidate.value_key,
            ) && allowedLabels.has(candidate.label),
        )
        .map((candidate) => candidate.value_key);
      dependencies.push({
        groupCode: sizeGroup.option_group_code,
        allowedValueKeys,
      });
    }
  }

  return dependencies;
}

export function buildProductConfiguration(
  detail: ProductDetail,
): ProductConfigurationModel {
  assertCatalogueIntegrity(detail);

  return {
    product: {
      id: detail.product.id,
      code: detail.product.product_code,
      name: detail.product.name,
      pricingBasis: detail.product.pricing_basis,
      availability: detail.product.availability,
      currencyCode: "GBP",
    },
    groups: detail.options.flatMap((group) => {
      if (group.option_kind === "NONE" || !group.group_name) return [];
      return [
        {
          id: group.id,
          code: group.option_group_code,
          name: group.group_name,
          kind: group.option_kind,
          displayOrder: group.display_order,
          required: group.option_kind === "VARIANT",
          selectionMode:
            group.group_name === MULTI_SELECT_GROUP ? "multiple" : "single",
          quantityMode:
            group.group_name === MULTI_SELECT_GROUP
              ? "independent"
              : "product-unit",
          values: group.values
            .filter((value) =>
              isProductOptionValueAllowed(
                detail.product.product_code,
                group.group_name,
                value.value_key,
              ),
            )
            .map((value) => ({
              id: value.id,
              key: value.value_key,
              label: value.label,
              displayOrder: value.display_order,
              priceStatus: configurationPriceStatus(detail, group, value),
              dependencies: configurationDependencies(detail, group, value),
            })),
        },
      ];
    }),
    includedComponents: detail.fixedComponents.map((component) => ({
      code: component.fixed_component_code,
      component: component.component,
    })),
  };
}

function validateRequestIdentity(
  detail: ProductDetail,
  request: ProductPricingRequest,
): void {
  if (!PRODUCT_CODE_PATTERN.test(request.productCode)) {
    pricingError(
      "INVALID_PRODUCT_IDENTIFIER",
      "The product identifier is invalid.",
    );
  }
  if (request.productCode !== detail.product.product_code) {
    pricingError(
      "PRODUCT_MISMATCH",
      "The requested product does not match the loaded catalogue product.",
      { productCode: request.productCode },
    );
  }
  if (!Number.isSafeInteger(request.quantity) || request.quantity <= 0) {
    pricingError("INVALID_QUANTITY", "Quantity must be a positive integer.", {
      productCode: request.productCode,
    });
  }
}

function resolveSelections(
  detail: ProductDetail,
  request: ProductPricingRequest,
): Map<string, ProductOptionValueRow[]> {
  const uniqueIds = new Set(request.selectedOptionValueIds);
  if (uniqueIds.size !== request.selectedOptionValueIds.length) {
    pricingError(
      "DUPLICATE_SELECTION",
      "The same option value cannot be selected more than once.",
      { productCode: request.productCode },
    );
  }

  const valueLookup = new Map<
    string,
    { group: ProductOptionWithValues; value: ProductOptionValueRow }
  >();
  for (const group of detail.options) {
    for (const value of group.values) {
      valueLookup.set(value.id, { group, value });
    }
  }

  const selectionsByGroup = new Map<string, ProductOptionValueRow[]>();
  for (const valueId of request.selectedOptionValueIds) {
    const resolved = valueLookup.get(valueId);
    if (!resolved) {
      pricingError(
        "UNKNOWN_SELECTION",
        "An option value is unknown or does not belong to this product.",
        { productCode: request.productCode, valueId },
      );
    }
    if (
      !isProductOptionValueAllowed(
        detail.product.product_code,
        resolved.group.group_name,
        resolved.value.value_key,
      )
    ) {
      pricingError(
        "UNSUPPORTED_COMBINATION",
        "This option is not sellable for the requested product.",
        { productCode: request.productCode, valueId },
      );
    }
    const selections = selectionsByGroup.get(resolved.group.id) ?? [];
    selections.push(resolved.value);
    selectionsByGroup.set(resolved.group.id, selections);
  }

  for (const group of detail.options) {
    const selections = selectionsByGroup.get(group.id) ?? [];
    if (group.option_kind === "VARIANT" && selections.length === 0) {
      pricingError(
        "MISSING_REQUIRED_SELECTION",
        "A required product variant has not been selected.",
        {
          productCode: request.productCode,
          groupCode: group.option_group_code,
        },
      );
    }
    if (
      selections.length > 1 &&
      group.group_name !== MULTI_SELECT_GROUP
    ) {
      pricingError(
        "TOO_MANY_SELECTIONS",
        "Only one value may be selected from this option group.",
        {
          productCode: request.productCode,
          groupCode: group.option_group_code,
        },
      );
    }
  }

  return selectionsByGroup;
}

function resolveOptionQuantities(
  detail: ProductDetail,
  request: ProductPricingRequest,
): Map<string, number> {
  const selectedIds = new Set(request.selectedOptionValueIds);
  const quantityByValue = new Map<string, number>();
  const groupByValueId = new Map<string, ProductOptionWithValues>();
  for (const group of detail.options) {
    for (const value of group.values) groupByValueId.set(value.id, group);
  }

  for (const [valueId, quantity] of Object.entries(
    request.optionValueQuantities ?? {},
  )) {
    if (!selectedIds.has(valueId)) {
      pricingError(
        "UNKNOWN_SELECTION",
        "A quantity was supplied for an option value that is not selected.",
        { productCode: request.productCode, valueId },
      );
    }
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      pricingError(
        "INVALID_QUANTITY",
        "Option quantities must be positive integers.",
        { productCode: request.productCode, valueId },
      );
    }
    const group = groupByValueId.get(valueId);
    if (group?.group_name !== MULTI_SELECT_GROUP && quantity !== 1) {
      pricingError(
        "INVALID_QUANTITY",
        "Only independent wardrobe companion items accept their own quantity.",
        { productCode: request.productCode, valueId },
      );
    }
    quantityByValue.set(valueId, quantity);
  }

  for (const valueId of request.selectedOptionValueIds) {
    if (!quantityByValue.has(valueId)) quantityByValue.set(valueId, 1);
  }
  return quantityByValue;
}

function validateDependencies(
  detail: ProductDetail,
  selectionsByGroup: ReadonlyMap<string, ProductOptionValueRow[]>,
): void {
  const materialGroup = groupByName(detail, "Material");
  const colourGroup = groupByName(detail, "Material-linked Colour");
  const material = selectionForGroup(selectionsByGroup, materialGroup);
  const colour = selectionForGroup(selectionsByGroup, colourGroup);

  if (
    material &&
    colour &&
    !colour.value_key.startsWith(`${material.value_key}_`)
  ) {
    pricingError(
      "INCOMPATIBLE_SELECTION",
      "The selected colour is not available for the selected material.",
      {
        productCode: detail.product.product_code,
        valueId: colour.id,
      },
    );
  }

  const size = selectionForGroup(selectionsByGroup, groupByName(detail, "Size"));
  const divanStorage = selectionForGroup(
    selectionsByGroup,
    groupByName(detail, "Divan Storage"),
  );
  if (size?.value_key === "single" && divanStorage?.value_key === "4_drawers") {
    pricingError(
      "UNSUPPORTED_COMBINATION",
      "Four drawers are not available with a Single divan bed.",
      { productCode: detail.product.product_code, valueId: divanStorage.id },
    );
  }

  for (const group of detail.options) {
    if (group.group_name !== "Headboard") continue;
    for (const selected of selectionsByGroup.get(group.id) ?? []) {
      if (
        selected.value_key === "lopez_wing_wooden_strut" ||
        /lopez wings?.*wooden strut/i.test(selected.label)
      ) {
        pricingError(
          "UNSUPPORTED_COMBINATION",
          "Lopez Wing is available only as a Free Standing headboard.",
          { productCode: detail.product.product_code, valueId: selected.id },
        );
      }
    }
  }
}

function resolveBasePrice(
  detail: ProductDetail,
  selectionsByGroup: ReadonlyMap<string, ProductOptionValueRow[]>,
) {
  let priceKey: string;
  if (detail.product.pricing_basis === "Base price") {
    priceKey = "base";
  } else if (detail.product.pricing_basis === "Size-based") {
    const size = selectionForGroup(
      selectionsByGroup,
      groupByName(detail, "Size"),
    );
    if (!size) {
      pricingError(
        "MISSING_REQUIRED_SELECTION",
        "A size is required to resolve this product price.",
        { productCode: detail.product.product_code },
      );
    }
    priceKey = size.value_key;
  } else {
    const chairCount = selectionForGroup(
      selectionsByGroup,
      groupByName(detail, "Chair Count"),
    );
    if (!chairCount) {
      pricingError(
        "MISSING_REQUIRED_SELECTION",
        "A chair count is required to resolve this set price.",
        { productCode: detail.product.product_code },
      );
    }
    priceKey = `${chairCount.value_key}_seater`;
  }

  const matches = detail.prices.filter((price) => price.price_key === priceKey);
  if (matches.length === 0) {
    pricingError(
      "MISSING_BASE_PRICE",
      "No authoritative base price exists for the selected configuration.",
      { productCode: detail.product.product_code, priceKey },
    );
  }
  if (matches.length > 1) {
    pricingError(
      "AMBIGUOUS_BASE_PRICE",
      "More than one authoritative base price matches the selection.",
      { productCode: detail.product.product_code, priceKey },
    );
  }
  return matches[0];
}

function resolveMaterialAdjustment(
  detail: ProductDetail,
  selectionsByGroup: ReadonlyMap<string, ProductOptionValueRow[]>,
): PricingAdjustment[] {
  if (detail.materialPriceAdjustments.length === 0) return [];

  const size = selectionForGroup(selectionsByGroup, groupByName(detail, "Size"));
  const material = selectionForGroup(
    selectionsByGroup,
    groupByName(detail, "Material"),
  );
  if (!size || !material) {
    pricingError(
      "MISSING_MATERIAL_ADJUSTMENT",
      "Size and material are required to resolve the material adjustment.",
      { productCode: detail.product.product_code },
    );
  }

  const matches = detail.materialPriceAdjustments.filter(
    (adjustment) =>
      adjustment.size === size.label && adjustment.material === material.label,
  );
  if (matches.length === 0) {
    pricingError(
      "MISSING_MATERIAL_ADJUSTMENT",
      "No authoritative material adjustment exists for this size and material.",
      { productCode: detail.product.product_code },
    );
  }
  if (matches.length > 1) {
    pricingError(
      "AMBIGUOUS_MATERIAL_ADJUSTMENT",
      "More than one material adjustment matches this size and material.",
      { productCode: detail.product.product_code },
    );
  }

  const adjustment = matches[0];
  return [
    {
      kind: "material-adjustment",
      sourceCode: adjustment.adjustment_code,
      label: `${adjustment.material} — ${adjustment.size}`,
      amountPence: adjustment.adjustment_pence,
      quantity: 1,
      totalPence: adjustment.adjustment_pence,
      scope: "product-unit",
    },
  ];
}

function resolveAddons(
  detail: ProductDetail,
  selectionsByGroup: ReadonlyMap<string, ProductOptionValueRow[]>,
  optionQuantities: ReadonlyMap<string, number>,
): PricingAdjustment[] {
  const adjustments: PricingAdjustment[] = [];
  const selectedSize = selectionForGroup(
    selectionsByGroup,
    groupByName(detail, "Size"),
  );

  for (const group of detail.options) {
    if (!group.group_name) continue;
    const selectedValues = selectionsByGroup.get(group.id) ?? [];
    if (group.group_name === MULTI_SELECT_GROUP) {
      for (const value of selectedValues) {
        const matches = matchingWardrobeAddons(detail, value);
        if (matches.length === 0) {
          pricingError(
            "MISSING_ADDON_PRICE",
            "This companion item has no product-specific catalogue mapping.",
            { productCode: detail.product.product_code, valueId: value.id },
          );
        }
        if (matches.length > 1) {
          pricingError(
            "AMBIGUOUS_ADDON_PRICE",
            "More than one companion-item price matches this selection.",
            { productCode: detail.product.product_code, valueId: value.id },
          );
        }
        const addon = matches[0];
        const quantity = optionQuantities.get(value.id) ?? 1;
        adjustments.push({
          kind: "wardrobe-addon",
          sourceCode: addon.wardrobe_addon_code,
          label: addon.addon_item,
          amountPence: addon.addon_price_pence,
          quantity,
          totalPence: safeMultiply(
            addon.addon_price_pence,
            quantity,
            detail.product.product_code,
          ),
          scope: "independent",
          optionValueId: value.id,
          relatedProductId: addon.addon_product_id,
        });
      }
      continue;
    }

    if (!BED_ADDON_GROUP_BY_OPTION_NAME[group.group_name]) continue;
    for (const value of selectedValues) {
      const matches = matchingBedAddons(
        detail,
        group,
        value,
        selectedSize?.label,
      );
      if (matches.length === 0 && isNeutralChoice(value)) continue;
      if (matches.length === 0) {
        pricingError(
          "MISSING_ADDON_PRICE",
          "This add-on has no product-specific eligible price mapping.",
          { productCode: detail.product.product_code, valueId: value.id },
        );
      }
      if (matches.length > 1) {
        pricingError(
          "AMBIGUOUS_ADDON_PRICE",
          "More than one product-specific add-on price matches this selection.",
          { productCode: detail.product.product_code, valueId: value.id },
        );
      }
      const addon = matches[0];
      adjustments.push({
        kind: "bed-addon",
        sourceCode: addon.addon_price_code,
        label: [addon.option_name, addon.option_detail]
          .filter(Boolean)
          .join(" — "),
        amountPence: addon.price_pence,
        quantity: 1,
        totalPence: addon.price_pence,
        scope: "product-unit",
      });
    }
  }

  return adjustments;
}

export function priceProductConfiguration(
  detail: ProductDetail,
  request: ProductPricingRequest,
): ProductPricingResult {
  assertCatalogueIntegrity(detail);
  validateRequestIdentity(detail, request);
  const selectionsByGroup = resolveSelections(detail, request);
  const optionQuantities = resolveOptionQuantities(detail, request);
  validateDependencies(detail, selectionsByGroup);

  const basePrice = resolveBasePrice(detail, selectionsByGroup);
  const adjustments = [
    ...resolveMaterialAdjustment(detail, selectionsByGroup),
    ...resolveAddons(detail, selectionsByGroup, optionQuantities),
  ];

  const merchandiseUnitTotalPence = adjustments
    .filter((adjustment) => adjustment.scope === "product-unit")
    .reduce(
    (total, adjustment) =>
      safeAdd(total, adjustment.amountPence, detail.product.product_code),
    basePrice.price_pence,
  );
  const configuredProductSubtotalPence = safeMultiply(
    merchandiseUnitTotalPence,
    request.quantity,
    detail.product.product_code,
  );
  const independentAddonsSubtotalPence = adjustments
    .filter((adjustment) => adjustment.scope === "independent")
    .reduce(
      (total, adjustment) =>
        safeAdd(total, adjustment.totalPence, detail.product.product_code),
      0,
    );
  const merchandiseSubtotalPence = safeAdd(
    configuredProductSubtotalPence,
    independentAddonsSubtotalPence,
    detail.product.product_code,
  );

  return {
    productId: detail.product.id,
    productCode: detail.product.product_code,
    currencyCode: "GBP",
    selectedOptionValueIds: [...request.selectedOptionValueIds],
    basePrice: {
      sourceCode: basePrice.price_code,
      key: basePrice.price_key,
      label: basePrice.price_label,
      amountPence: basePrice.price_pence,
    },
    adjustments,
    includedComponents: detail.fixedComponents.map(
      (component) => component.component,
    ),
    merchandiseUnitTotalPence,
    quantity: request.quantity,
    configuredProductSubtotalPence,
    independentAddonsSubtotalPence,
    merchandiseSubtotalPence,
  };
}
