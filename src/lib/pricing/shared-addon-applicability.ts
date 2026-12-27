import type { BedAddonGroup, BedAddonRow, BedSize } from "@/types/database";

export type SharedBedAddonGroup = Extract<
  BedAddonGroup,
  "Standard Mattress Add-on" | "Divan Storage Upgrade" | "Divan Headboard"
>;

type SharedAddonProductMap = Readonly<
  Record<string, readonly BedSize[]>
>;

type SharedAddonRule = Readonly<{
  optionGroupName: "Mattress" | "Divan Storage" | "Headboard";
  products: SharedAddonProductMap;
}>;

const ALL_BED_SIZES = [
  "Single",
  "Small Double",
  "Double",
  "King Size",
] as const satisfies readonly BedSize[];
const SINGLE_AND_DOUBLE = ["Single", "Double"] as const satisfies readonly BedSize[];
const SINGLE_DOUBLE_AND_KING = [
  "Single",
  "Double",
  "King Size",
] as const satisfies readonly BedSize[];
const BF_P041_SIZES = [
  "Single",
  "Small Double",
  "Double",
] as const satisfies readonly BedSize[];

/**
 * Reviewed Phase 3A.2 applicability policy.
 *
 * Product codes are deliberately enumerated. Category membership, names, and
 * free-form configuration prose must never grant add-on eligibility.
 */
export const SHARED_BED_ADDON_APPLICABILITY = {
  "Standard Mattress Add-on": {
    optionGroupName: "Mattress",
    products: {
      "BF-P020": ALL_BED_SIZES,
      "BF-P021": ALL_BED_SIZES,
      "BF-P022": ALL_BED_SIZES,
      "BF-P023": ALL_BED_SIZES,
      "BF-P024": ALL_BED_SIZES,
      "BF-P025": ALL_BED_SIZES,
      "BF-P026": ALL_BED_SIZES,
      "BF-P027": ALL_BED_SIZES,
      "BF-P035": ALL_BED_SIZES,
      "BF-P036": ALL_BED_SIZES,
      "BF-P037": ALL_BED_SIZES,
      "BF-P038": ALL_BED_SIZES,
      "BF-P041": BF_P041_SIZES,
      "BF-P042": ALL_BED_SIZES,
      "BF-P043": SINGLE_AND_DOUBLE,
      "BF-P044": SINGLE_AND_DOUBLE,
      "BF-P045": ALL_BED_SIZES,
      "BF-P046": ALL_BED_SIZES,
      "BF-P047": SINGLE_AND_DOUBLE,
      "BF-P048": SINGLE_AND_DOUBLE,
      "BF-P049": SINGLE_DOUBLE_AND_KING,
      "BF-P050": SINGLE_DOUBLE_AND_KING,
      "BF-P058": ALL_BED_SIZES,
      "BF-P059": ALL_BED_SIZES,
      "BF-P060": ALL_BED_SIZES,
      "BF-P061": ALL_BED_SIZES,
      "BF-P062": ALL_BED_SIZES,
      "BF-P063": ALL_BED_SIZES,
      "BF-P064": ALL_BED_SIZES,
      "BF-P065": ALL_BED_SIZES,
      "BF-P066": ALL_BED_SIZES,
      "BF-P067": ALL_BED_SIZES,
      "BF-P068": ALL_BED_SIZES,
      "BF-P069": ALL_BED_SIZES,
      "BF-P070": ALL_BED_SIZES,
      "BF-P071": ALL_BED_SIZES,
    },
  },
  "Divan Storage Upgrade": {
    optionGroupName: "Divan Storage",
    products: {
      "BF-P020": ALL_BED_SIZES,
      "BF-P021": ALL_BED_SIZES,
      "BF-P022": ALL_BED_SIZES,
      "BF-P023": ALL_BED_SIZES,
      "BF-P024": ALL_BED_SIZES,
      "BF-P025": ALL_BED_SIZES,
      "BF-P026": ALL_BED_SIZES,
      "BF-P027": ALL_BED_SIZES,
      "BF-P028": ALL_BED_SIZES,
      "BF-P029": ALL_BED_SIZES,
      "BF-P030": ALL_BED_SIZES,
      "BF-P031": ALL_BED_SIZES,
      "BF-P032": ALL_BED_SIZES,
      "BF-P033": ALL_BED_SIZES,
      "BF-P034": ALL_BED_SIZES,
    },
  },
  "Divan Headboard": {
    optionGroupName: "Headboard",
    products: {
      "BF-P021": ALL_BED_SIZES,
      "BF-P022": ALL_BED_SIZES,
      "BF-P023": ALL_BED_SIZES,
      "BF-P024": ALL_BED_SIZES,
      "BF-P025": ALL_BED_SIZES,
      "BF-P026": ALL_BED_SIZES,
      "BF-P027": ALL_BED_SIZES,
      "BF-P028": ALL_BED_SIZES,
      "BF-P029": ALL_BED_SIZES,
      "BF-P030": ALL_BED_SIZES,
      "BF-P031": ALL_BED_SIZES,
      "BF-P032": ALL_BED_SIZES,
      "BF-P033": ALL_BED_SIZES,
      "BF-P034": ALL_BED_SIZES,
      "BF-P035": ALL_BED_SIZES,
      "BF-P036": ALL_BED_SIZES,
    },
  },
} as const satisfies Readonly<Record<SharedBedAddonGroup, SharedAddonRule>>;

const SHARED_ADDON_GROUPS = new Set<string>(
  Object.keys(SHARED_BED_ADDON_APPLICABILITY),
);

export function isSharedBedAddonGroup(
  group: BedAddonGroup,
): group is SharedBedAddonGroup {
  return SHARED_ADDON_GROUPS.has(group);
}

export function isSharedBedAddonApplicableToProduct(
  productCode: string,
  addon: BedAddonRow,
): boolean {
  if (addon.target_product_id !== null || !isSharedBedAddonGroup(addon.addon_group)) {
    return false;
  }

  const rule = SHARED_BED_ADDON_APPLICABILITY[addon.addon_group];
  const supportedSizes = rule.products[productCode as keyof typeof rule.products];
  return (
    addon.size !== null &&
    supportedSizes !== undefined &&
    supportedSizes.some((size) => size === addon.size)
  );
}

export function isProductOptionValueAllowed(
  productCode: string,
  groupName: string | null,
  valueKey: string,
): boolean {
  return !(
    productCode === "BF-P041" &&
    groupName === "Size" &&
    valueKey === "king_size"
  );
}

export function isProductPriceKeyAllowed(
  productCode: string,
  priceKey: string,
): boolean {
  return !(productCode === "BF-P041" && priceKey === "king_size");
}
