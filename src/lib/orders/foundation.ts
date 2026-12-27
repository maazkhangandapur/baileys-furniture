import type { CheckoutPreviewResult } from "../checkout/engine.ts";
import { normalizeUkMobile } from "../checkout/guest.ts";
import type { OrderCreationRequest, RequestedOrderPaymentMethod } from "./contract.ts";

export type OrderStatus =
  | "new"
  | "confirmed"
  | "dispatched"
  | "delivered"
  | "cancelled";
export type OrderPaymentRequirement = "cod_eligible" | "advance_payment_required";
export type OrderPaymentState =
  | "pending_collection"
  | "pending_gateway"
  | "paid"
  | "failed"
  | "refunded";

export type OrderPreparationErrorCode =
  | "CHECKOUT_NOT_READY"
  | "CASH_ON_DELIVERY_NOT_AVAILABLE"
  | "PAYMENT_INTEGRATION_UNAVAILABLE"
  | "INCONSISTENT_SNAPSHOT";

export class OrderPreparationError extends Error {
  readonly code: OrderPreparationErrorCode;

  constructor(code: OrderPreparationErrorCode, message: string) {
    super(message);
    this.name = "OrderPreparationError";
    this.code = code;
  }
}

export type OrderConfigurationSnapshot = Readonly<{
  displayOrder: number;
  optionGroupId: string;
  optionGroupCode: string;
  optionGroupLabel: string;
  optionValueId: string;
  optionValueKey: string;
  optionValueLabel: string;
  selectedQuantity: number | null;
}>;

export type OrderAdjustmentSnapshot = Readonly<{
  adjustmentKind: "material_adjustment" | "bed_addon" | "wardrobe_addon";
  sourceCode: string;
  label: string;
  scope: "product_unit" | "independent";
  optionValueId: string | null;
  relatedProductId: string | null;
  unitAmountPence: number;
  quantity: number;
  totalAmountPence: number;
}>;

export type OrderAssemblySnapshot = Readonly<{
  label: string;
  unitChargePence: number;
  quantity: number;
  totalChargePence: number;
  paymentTiming: "pay_technician_after_completion";
}>;

export type OrderItemSnapshot = Readonly<{
  linePosition: number;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  codEligibleAtOrder: boolean;
  basePriceSourceCode: string;
  basePriceLabel: string;
  baseUnitPricePence: number;
  configuredUnitPricePence: number;
  configuredProductSubtotalPence: number;
  independentAddonsSubtotalPence: number;
  lineTotalPence: number;
  configurations: readonly OrderConfigurationSnapshot[];
  adjustments: readonly OrderAdjustmentSnapshot[];
  assembly: OrderAssemblySnapshot | null;
}>;

export type OrderSnapshotDraft = Readonly<{
  order: Readonly<{
    status: "new" | "confirmed";
    paymentRequirement: OrderPaymentRequirement;
    paymentMethod: RequestedOrderPaymentMethod;
    paymentState: "pending_collection" | "paid";
    currencyCode: "GBP";
    customerFullName: string;
    customerEmail: string;
    customerMobile: string;
    deliveryAddressLine1: string;
    deliveryAddressLine2: string | null;
    deliveryTownCity: string;
    deliveryPostcode: string;
    deliveryFloorNumber: number;
    deliveryHasSuitableWorkingLift: boolean;
    deliveryInstructions: string | null;
    merchandiseSubtotalPence: number;
    deliveryChargePence: 0;
    floorHandlingChargePence: number;
    orderPaymentTotalPence: number;
    assemblyTotalPence: number;
  }>;
  items: readonly OrderItemSnapshot[];
  totals: Readonly<{
    totalPence: number;
  }>;
}>;

function preparationError(
  code: OrderPreparationErrorCode,
  message: string,
): never {
  throw new OrderPreparationError(code, message);
}

function checkedAdd(left: number, right: number): number {
  const total = left + right;
  if (!Number.isSafeInteger(total)) {
    preparationError("INCONSISTENT_SNAPSHOT", "The order total is too large.");
  }
  return total;
}

function checkedMultiply(left: number, right: number): number {
  const total = left * right;
  if (!Number.isSafeInteger(total)) {
    preparationError("INCONSISTENT_SNAPSHOT", "The order total is too large.");
  }
  return total;
}

function optionalTrimmed(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function requireOrderablePayment(
  request: OrderCreationRequest,
  preview: CheckoutPreviewResult,
): void {
  if (!preview.validationPassed) {
    preparationError(
      "CHECKOUT_NOT_READY",
      "The basket, customer details, or delivery address is not ready for an order.",
    );
  }
  if (request.paymentMethod === "card") {
    return;
  }
  if (preview.payment.method === "advance_payment_required") {
    preparationError(
      "PAYMENT_INTEGRATION_UNAVAILABLE",
      "Advance-payment orders cannot be accepted until payment integration is available.",
    );
  }
  if (
    preview.payment.method !== "cod_available" ||
    request.paymentMethod !== "cash_on_delivery"
  ) {
    preparationError(
      "CASH_ON_DELIVERY_NOT_AVAILABLE",
      "The requested payment method is not available for this order.",
    );
  }
}

function itemSnapshot(
  line: CheckoutPreviewResult["basket"]["lines"][number],
  preview: CheckoutPreviewResult,
): OrderItemSnapshot {
  if (!line.valid || !line.product || !line.quote) {
    return preparationError(
      "INCONSISTENT_SNAPSHOT",
      "A validated order line is missing its authoritative snapshot.",
    );
  }
  const assemblyLine = preview.assembly.selectedLines.find(
    (candidate) => candidate.lineIndex === line.index,
  );
  const adjustments = line.quote.adjustments.map((adjustment) => {
    const quantity =
      adjustment.scope === "product-unit"
        ? line.quote!.quantity
        : adjustment.quantity;
    return {
      adjustmentKind: adjustment.kind.replaceAll("-", "_") as
        | "material_adjustment"
        | "bed_addon"
        | "wardrobe_addon",
      sourceCode: adjustment.sourceCode,
      label: adjustment.label,
      scope: adjustment.scope.replace("-", "_") as
        | "product_unit"
        | "independent",
      optionValueId: adjustment.optionValueId ?? null,
      relatedProductId: adjustment.relatedProductId ?? null,
      unitAmountPence: adjustment.amountPence,
      quantity,
      totalAmountPence: checkedMultiply(adjustment.amountPence, quantity),
    };
  });
  return {
    linePosition: line.index,
    productId: line.quote.productId,
    productCode: line.product.code,
    productName: line.product.name,
    quantity: line.quote.quantity,
    codEligibleAtOrder: line.product.codEligible,
    basePriceSourceCode: line.quote.basePrice.sourceCode,
    basePriceLabel: line.quote.basePrice.label,
    baseUnitPricePence: line.quote.basePrice.amountPence,
    configuredUnitPricePence: line.quote.merchandiseUnitTotalPence,
    configuredProductSubtotalPence:
      line.quote.configuredProductSubtotalPence,
    independentAddonsSubtotalPence:
      line.quote.independentAddonsSubtotalPence,
    lineTotalPence: line.quote.merchandiseSubtotalPence,
    configurations: [...line.selections]
      .sort(
        (left, right) =>
          left.displayOrder - right.displayOrder ||
          left.valueId.localeCompare(right.valueId),
      )
      .map((selection) => ({
        displayOrder: selection.displayOrder,
        optionGroupId: selection.groupId,
        optionGroupCode: selection.groupCode,
        optionGroupLabel: selection.group,
        optionValueId: selection.valueId,
        optionValueKey: selection.valueKey,
        optionValueLabel: selection.value,
        selectedQuantity: selection.quantity ?? null,
      })),
    adjustments,
    assembly: assemblyLine
      ? {
          label: assemblyLine.label,
          unitChargePence: assemblyLine.unitChargePence,
          quantity: assemblyLine.quantity,
          totalChargePence: assemblyLine.totalChargePence,
          paymentTiming: assemblyLine.paymentTiming,
        }
      : null,
  };
}

/**
 * Converts an authoritative preview into immutable values for the atomic
 * database RPC. It never accepts prices from the request.
 */
export function buildOrderSnapshotDraft(
  request: OrderCreationRequest,
  preview: CheckoutPreviewResult,
): OrderSnapshotDraft {
  requireOrderablePayment(request, preview);
  const normalizedMobile = normalizeUkMobile(request.guest.mobile);
  const normalizedPostcode = preview.delivery.normalizedPostcode?.replace(" ", "");
  if (
    !normalizedMobile ||
    !normalizedPostcode ||
    preview.payment.merchandiseSubtotalPence === null ||
    preview.payment.websiteOrderPaymentTotalPence === null
  ) {
    return preparationError(
      "INCONSISTENT_SNAPSHOT",
      "The authoritative checkout snapshot is incomplete.",
    );
  }

  const items = preview.basket.lines.map((line) => itemSnapshot(line, preview));
  const merchandiseSubtotalPence = items.reduce(
    (total, item) => checkedAdd(total, item.lineTotalPence),
    0,
  );
  const assemblyTotalPence = items.reduce(
    (total, item) => checkedAdd(total, item.assembly?.totalChargePence ?? 0),
    0,
  );
  if (
    merchandiseSubtotalPence !== preview.payment.merchandiseSubtotalPence ||
    assemblyTotalPence !== preview.assembly.technicianPaymentTotalPence ||
    preview.payment.websiteOrderPaymentTotalPence !==
      checkedAdd(
        checkedAdd(merchandiseSubtotalPence, preview.payment.deliveryChargePence),
        preview.payment.floorHandlingChargePence,
      )
  ) {
    return preparationError(
      "INCONSISTENT_SNAPSHOT",
      "The authoritative checkout totals are inconsistent.",
    );
  }

  return {
    order: {
      status: request.paymentMethod === "card" ? "confirmed" : "new",
      paymentRequirement:
        preview.payment.method === "advance_payment_required"
          ? "advance_payment_required"
          : "cod_eligible",
      paymentMethod: request.paymentMethod,
      paymentState:
        request.paymentMethod === "card" ? "paid" : "pending_collection",
      currencyCode: "GBP",
      customerFullName: request.guest.fullName.trim(),
      customerEmail: request.guest.email.trim().toLowerCase(),
      customerMobile: normalizedMobile,
      deliveryAddressLine1: request.guest.addressLine1.trim(),
      deliveryAddressLine2: optionalTrimmed(request.guest.addressLine2),
      deliveryTownCity: request.guest.townCity.trim(),
      deliveryPostcode: normalizedPostcode,
      deliveryFloorNumber: request.delivery.floorNumber,
      deliveryHasSuitableWorkingLift:
        request.delivery.floorNumber > 0 &&
        request.delivery.hasSuitableWorkingLift,
      deliveryInstructions: optionalTrimmed(request.guest.deliveryInstructions),
      merchandiseSubtotalPence,
      deliveryChargePence: 0,
      floorHandlingChargePence: preview.payment.floorHandlingChargePence,
      orderPaymentTotalPence:
        preview.payment.websiteOrderPaymentTotalPence,
      assemblyTotalPence,
    },
    items,
    totals: {
      totalPence: preview.payment.websiteOrderPaymentTotalPence,
    },
  };
}

export function isValidOrderStatusTransition(
  from: OrderStatus,
  to: OrderStatus,
): boolean {
  if (from === to) return true;
  if (from === "new") return to === "confirmed" || to === "cancelled";
  if (from === "confirmed")
    return to === "dispatched" || to === "delivered" || to === "cancelled";
  if (from === "dispatched") return to === "delivered" || to === "cancelled";
  return false;
}

export type SafeOrderConfirmation = Readonly<{
  orderReference: string;
  status: OrderStatus;
  orderPaymentTotalPence: number;
  assemblyTotalPence: number;
}>;

export function toSafeOrderConfirmation(
  order: SafeOrderConfirmation,
): SafeOrderConfirmation {
  return {
    orderReference: order.orderReference,
    status: order.status,
    orderPaymentTotalPence: order.orderPaymentTotalPence,
    assemblyTotalPence: order.assemblyTotalPence,
  };
}
