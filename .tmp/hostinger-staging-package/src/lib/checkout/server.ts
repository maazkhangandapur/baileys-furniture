import "server-only";

import {
  getCurrentProductDetailByCode,
  getProductDetailByCode,
} from "@/lib/catalogue/repository";
import type { CheckoutPreviewRequest } from "./contract";
import { getCurrentDeliveryEligibility } from "./delivery-rules.server";
import {
  previewCheckoutAgainstCatalogue,
  type CheckoutPreviewResult,
} from "./engine";

export async function previewServerCheckout(
  request: CheckoutPreviewRequest,
): Promise<CheckoutPreviewResult> {
  const products = new Map<
    string,
    ReturnType<typeof getProductDetailByCode>
  >();
  return previewCheckoutAgainstCatalogue(
    request,
    (productCode) => {
      const existing = products.get(productCode);
      if (existing) return existing;
      const pending = getProductDetailByCode(productCode);
      products.set(productCode, pending);
      return pending;
    },
    getCurrentDeliveryEligibility,
  );
}

/**
 * Order submission deliberately bypasses the storefront cache. The browser
 * preview remains cached for performance, but placement always re-reads the
 * current product, configuration, price, availability and delivery records.
 */
export async function previewCurrentServerCheckout(
  request: CheckoutPreviewRequest,
): Promise<CheckoutPreviewResult> {
  const products = new Map<
    string,
    ReturnType<typeof getCurrentProductDetailByCode>
  >();
  return previewCheckoutAgainstCatalogue(
    request,
    (productCode) => {
      const existing = products.get(productCode);
      if (existing) return existing;
      const pending = getCurrentProductDetailByCode(productCode);
      products.set(productCode, pending);
      return pending;
    },
    getCurrentDeliveryEligibility,
  );
}
