import "server-only";

import { getProductDetailByCode } from "@/lib/catalogue/repository";
import type { BasketValidationRequest } from "./validation-contract";
import {
  validateBasketAgainstCatalogue,
  type BasketValidationResult,
} from "./validate";

export async function validateServerBasket(
  request: BasketValidationRequest,
): Promise<BasketValidationResult> {
  const products = new Map<
    string,
    ReturnType<typeof getProductDetailByCode>
  >();
  return validateBasketAgainstCatalogue(request, (productCode) => {
    const existing = products.get(productCode);
    if (existing) return existing;
    const pending = getProductDetailByCode(productCode);
    products.set(productCode, pending);
    return pending;
  });
}
