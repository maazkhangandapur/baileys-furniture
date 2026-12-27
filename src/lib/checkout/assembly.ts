import type { CatalogueSection } from "@/types/database";

export type AssemblyProduct = Readonly<{
  code: string;
  name: string;
  section: CatalogueSection;
  collection: string;
}>;

export type AssemblyOffer = Readonly<{
  label: string;
  unitChargePence: number;
  paymentTiming: "pay_technician_after_completion";
}>;

const MILLAN_FEES: Readonly<Record<string, number>> = {
  "BF-P136": 5_000,
  "BF-P137": 6_000,
  "BF-P138": 6_000,
  "BF-P139": 7_000,
  "BF-P140": 8_000,
};

export function assemblyOfferForProduct(
  product: AssemblyProduct,
): AssemblyOffer | null {
  let unitChargePence: number | undefined;
  let label: string | undefined;
  if (
    product.section === "Beds" &&
    ["Divan Beds", "Divan Ottoman Beds"].includes(product.collection)
  ) {
    unitChargePence = 2_000;
    label = "Divan bed assembly";
  } else if (product.section === "Beds") {
    unitChargePence = 4_000;
    label = "Bed assembly";
  } else if (product.section === "Sofas") {
    unitChargePence = 4_000;
    label = "Sofa assembly";
  } else if (product.section === "Sofa Beds") {
    unitChargePence = 4_000;
    label = "Sofa bed assembly";
  } else if (product.section === "Dining Tables") {
    unitChargePence = 3_000;
    label = "Dining table or set assembly";
  } else if (product.section === "Occasional Furniture") {
    unitChargePence = 1_000;
    label = "Occasional furniture assembly";
  } else if (product.section === "Wardrobes" && MILLAN_FEES[product.code]) {
    unitChargePence = MILLAN_FEES[product.code];
    label = "Millan wardrobe assembly";
  }
  if (unitChargePence === undefined || label === undefined) return null;
  return {
    label,
    unitChargePence,
    paymentTiming: "pay_technician_after_completion",
  };
}
