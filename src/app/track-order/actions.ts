"use server";

import {
  getPublicOrderTracking,
  type PublicTrackingResult,
} from "@/lib/orders/tracking.server";

export type OrderTrackingActionResult =
  | { ok: true; tracking: PublicTrackingResult }
  | { ok: false; error: string };

export async function lookupOrderTrackingAction(
  reference: string,
  postcode: string,
): Promise<OrderTrackingActionResult> {
  const cleanRef = reference.trim().toUpperCase();
  const cleanPostcode = postcode.trim();

  if (!cleanRef) {
    return { ok: false, error: "Please enter your Order Reference." };
  }

  if (!cleanPostcode) {
    return { ok: false, error: "Please enter your delivery postcode." };
  }

  try {
    const result = await getPublicOrderTracking(cleanRef, cleanPostcode);
    if (!result) {
      return {
        ok: false,
        error:
          "No order found matching this reference and delivery postcode. Please check your details and try again.",
      };
    }

    return { ok: true, tracking: result };
  } catch {
    return {
      ok: false,
      error:
        "Order tracking is temporarily unavailable. Please try again shortly or contact customer support.",
    };
  }
}
