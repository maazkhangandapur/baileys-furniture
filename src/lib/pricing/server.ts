import "server-only";

import { getProductDetailByCode } from "@/lib/catalogue/repository";
import {
  buildProductConfiguration,
  priceProductConfiguration,
  ProductPricingError,
  type ProductConfigurationModel,
  type ProductPricingRequest,
  type ProductPricingResult,
} from "./engine";

export async function getServerProductConfiguration(
  productCode: string,
): Promise<ProductConfigurationModel | null> {
  const detail = await getProductDetailByCode(productCode);
  return detail ? buildProductConfiguration(detail) : null;
}

export async function calculateServerProductPrice(
  request: ProductPricingRequest,
): Promise<ProductPricingResult> {
  const detail = await getProductDetailByCode(request.productCode);
  if (!detail) {
    throw new ProductPricingError(
      "UNKNOWN_PRODUCT",
      "The requested product is not available in the public catalogue.",
      { productCode: request.productCode },
    );
  }
  return priceProductConfiguration(detail, request);
}

export type {
  ProductConfigurationModel,
  ProductPricingRequest,
  ProductPricingResult,
} from "./engine";
