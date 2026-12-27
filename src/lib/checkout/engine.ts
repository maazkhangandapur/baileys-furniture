import type { ProductDetail } from "../catalogue/types.ts";
import {
  validateBasketAgainstCatalogue,
  type BasketPaymentState,
  type BasketValidationResult,
} from "../basket/validate.ts";
import type { CheckoutPreviewRequest } from "./contract.ts";
import {
  assemblyOfferForProduct,
  type AssemblyOffer,
} from "./assembly.ts";
import {
  calculateFloorHandlingCharge,
  evaluateDeliveryPostcode,
  type DeliveryEligibility,
} from "./delivery.ts";
import { validateGuestDetails, type GuestFieldErrors } from "./guest.ts";

type ProductLoader = (productCode: string) => Promise<ProductDetail | null>;
type DeliveryEligibilityProvider = (
  postcode: string,
) => Promise<DeliveryEligibility>;

export type CheckoutAssemblyLine = Readonly<{
  lineIndex: number;
  productCode: string;
  productName: string;
  quantity: number;
  label: string;
  unitChargePence: number;
  totalChargePence: number;
  selected: boolean;
  paymentTiming: AssemblyOffer["paymentTiming"];
}>;

export type CheckoutPreviewResult = Readonly<{
  basket: BasketValidationResult;
  guest: Readonly<{
    valid: boolean;
    fieldErrors: GuestFieldErrors;
  }>;
  delivery: DeliveryEligibility;
  floorHandling: Readonly<{
    floorNumber: number;
    hasSuitableWorkingLift: boolean;
    chargePence: number;
    appliedOncePerOrder: true;
  }>;
  assembly: Readonly<{
    availableLines: readonly CheckoutAssemblyLine[];
    selectedLines: readonly CheckoutAssemblyLine[];
    technicianPaymentTotalPence: number;
    includedInWebsitePayment: false;
  }>;
  payment: Readonly<{
    basketState: BasketPaymentState;
    method: "cod_available" | "advance_payment_required" | "not_ready";
    merchandiseSubtotalPence: number | null;
    deliveryChargePence: 0;
    floorHandlingChargePence: number;
    websiteOrderPaymentTotalPence: number | null;
    paymentCollectionAvailable: false;
  }>;
  errors: readonly Readonly<{ code: string; message: string }>[];
  validationPassed: boolean;
  readyForOrderCreation: false;
}>;

function checkedMultiply(left: number, right: number): number {
  const result = left * right;
  if (!Number.isSafeInteger(result)) throw new RangeError("Checkout total overflow.");
  return result;
}

function checkedAdd(left: number, right: number): number {
  const result = left + right;
  if (!Number.isSafeInteger(result)) throw new RangeError("Checkout total overflow.");
  return result;
}

export async function previewCheckoutAgainstCatalogue(
  request: CheckoutPreviewRequest,
  loadProduct: ProductLoader,
  checkDelivery: DeliveryEligibilityProvider = async (postcode) =>
    evaluateDeliveryPostcode(postcode),
): Promise<CheckoutPreviewResult> {
  const basket = await validateBasketAgainstCatalogue(
    { lines: request.lines },
    loadProduct,
  );
  const guestValidation = validateGuestDetails(request.guest);
  const delivery = await checkDelivery(request.guest.postcode);
  const fieldErrors: GuestFieldErrors = { ...guestValidation.errors };
  if (delivery.state === "invalid") fieldErrors.postcode = delivery.message;

  const floorHandlingChargePence = calculateFloorHandlingCharge(
    request.delivery.floorNumber,
    request.delivery.hasSuitableWorkingLift,
  );
  const selectedIndexes = new Set(request.assemblyLineIndexes);
  const availableLines: CheckoutAssemblyLine[] = [];
  for (const line of basket.lines) {
    if (!line.valid || !line.product || !line.quote) continue;
    const offer = assemblyOfferForProduct(line.product);
    if (!offer) continue;
    availableLines.push({
      lineIndex: line.index,
      productCode: line.product.code,
      productName: line.product.name,
      quantity: line.quote.quantity,
      label: offer.label,
      unitChargePence: offer.unitChargePence,
      totalChargePence: checkedMultiply(offer.unitChargePence, line.quote.quantity),
      selected: selectedIndexes.has(line.index),
      paymentTiming: offer.paymentTiming,
    });
  }

  const eligibleIndexes = new Set(availableLines.map((line) => line.lineIndex));
  const invalidAssemblySelection = request.assemblyLineIndexes.find(
    (index) => !eligibleIndexes.has(index),
  );
  const errors: Array<{ code: string; message: string }> = [];
  if (invalidAssemblySelection !== undefined) {
    errors.push({
      code: "ASSEMBLY_NOT_AVAILABLE",
      message: "Assembly is not available for one of the selected basket lines.",
    });
  }
  if (delivery.state === "unconfigured") {
    errors.push({
      code: "DELIVERY_ZONES_UNCONFIGURED",
      message: delivery.message,
    });
  } else if (delivery.state === "ineligible") {
    errors.push({ code: "DELIVERY_POSTCODE_INELIGIBLE", message: delivery.message });
  } else if (delivery.state === "unavailable") {
    errors.push({ code: "DELIVERY_RULES_UNAVAILABLE", message: delivery.message });
  }

  const selectedLines = availableLines.filter((line) => line.selected);
  const technicianPaymentTotalPence = selectedLines.reduce(
    (total, line) => checkedAdd(total, line.totalChargePence),
    0,
  );
  const merchandiseSubtotalPence = basket.merchandiseSubtotalPence;
  const websiteOrderPaymentTotalPence =
    merchandiseSubtotalPence === null
      ? null
      : checkedAdd(merchandiseSubtotalPence, floorHandlingChargePence);
  const method =
    basket.paymentState === "cod_eligible"
      ? "cod_available"
      : basket.paymentState === "advance_payment_only"
        ? "advance_payment_required"
        : "not_ready";
  const guestValid =
    guestValidation.valid && delivery.state !== "invalid";
  const validationPassed =
    basket.readyForCheckout &&
    guestValid &&
    delivery.eligible &&
    errors.length === 0;

  return {
    basket,
    guest: { valid: guestValid, fieldErrors },
    delivery,
    floorHandling: {
      floorNumber: request.delivery.floorNumber,
      hasSuitableWorkingLift: request.delivery.hasSuitableWorkingLift,
      chargePence: floorHandlingChargePence,
      appliedOncePerOrder: true,
    },
    assembly: {
      availableLines,
      selectedLines,
      technicianPaymentTotalPence,
      includedInWebsitePayment: false,
    },
    payment: {
      basketState: basket.paymentState,
      method,
      merchandiseSubtotalPence,
      deliveryChargePence: 0,
      floorHandlingChargePence,
      websiteOrderPaymentTotalPence,
      paymentCollectionAvailable: false,
    },
    errors,
    validationPassed,
    readyForOrderCreation: false,
  };
}
