import "server-only";

import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { getCatalogueSupabaseConfig } from "@/lib/supabase/catalogue-env";
import {
  resolveDeliveryEligibilityWithDecisionLoader,
  type DeliveryPostcodeDecision,
  type DeliveryEligibility,
} from "./delivery";

const DELIVERY_POSTCODE_DECISIONS = new Set<DeliveryPostcodeDecision>([
  "eligible",
  "ineligible",
  "unconfigured",
  "invalid",
]);

export class DeliveryRulesUnavailableError extends Error {
  constructor(message = "Delivery rules are unavailable.") {
    super(message);
    this.name = "DeliveryRulesUnavailableError";
  }
}

function createDeliveryRulesClient() {
  const { url, publishableKey } = getCatalogueSupabaseConfig();
  return createClient<Database>(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: {
      fetch(input, init) {
        return fetch(input, { ...init, cache: "no-store" });
      },
    },
  });
}

export async function loadDeliveryPostcodeDecision(
  normalizedPostcode: string,
): Promise<DeliveryPostcodeDecision> {
  const { data, error } = await createDeliveryRulesClient().rpc(
    "check_delivery_postcode",
    { p_normalized_postcode: normalizedPostcode },
  );
  if (
    error ||
    typeof data !== "string" ||
    !DELIVERY_POSTCODE_DECISIONS.has(data as DeliveryPostcodeDecision)
  ) {
    throw new DeliveryRulesUnavailableError();
  }
  return data as DeliveryPostcodeDecision;
}

export function getCurrentDeliveryEligibility(
  postcode: string,
): Promise<DeliveryEligibility> {
  return resolveDeliveryEligibilityWithDecisionLoader(
    postcode,
    loadDeliveryPostcodeDecision,
  );
}
