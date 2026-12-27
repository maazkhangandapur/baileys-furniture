/**
 * Centralized UK business identity and e-commerce compliance configuration.
 */
export const UK_LEGAL_CONFIG = {
  tradingName: "Baileys Furniture",
  legalEntityName: "Baileys Furniture Ltd",
  companyNumber: "13690145" as string | null,
  // Optional: populate UK VAT registration number when VAT-registered, otherwise keep null.
  vatNumber: null as string | null,
  // Replace with Companies House registered office street address when confirmed.
  registeredAddress: "United Kingdom",
  supportPhoneDisplay: "+44 20 8129 4725",
  supportPhoneHref: "tel:+442081294725",
  whatsappHref: "https://wa.me/442081294725",
  supportEmail: "support@baileysfurniture.co.uk",
  ordersEmail: "orders@baileysfurniture.co.uk",
  serviceHours: "Monday – Saturday, 9:00am – 6:00pm GMT/BST",
  policyLastUpdated: "December 2026",
  governingLaw: "England and Wales",
  jurisdictionCourts: "courts of England and Wales",
} as const;

/**
 * Returns `true` only when `companyNumber` contains a confirmed registration
 * number rather than an unset or placeholder marker.
 */
export function hasConfirmedCompanyNumber(
  companyNumber: string | null | undefined,
): companyNumber is string {
  if (!companyNumber) return false;
  const trimmed = companyNumber.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !lower.startsWith("pending") && !lower.startsWith("todo");
}

/**
 * Returns `true` when `registeredAddress` contains a street-level office
 * address beyond the country-level `"United Kingdom"` default.
 */
export function hasStreetRegisteredAddress(
  address: string | null | undefined,
): address is string {
  if (!address) return false;
  const trimmed = address.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return lower !== "united kingdom" && !lower.includes("confirm registered");
}
