export type DeliveryEligibilityState =
  | "eligible"
  | "ineligible"
  | "unconfigured"
  | "unavailable"
  | "invalid";

export type DeliveryRuleMatchType =
  | "area"
  | "outward"
  | "sector"
  | "full_postcode";
export type DeliveryRuleDecision = "allow" | "deny";
export type DeliveryPostcodeDecision =
  | "eligible"
  | "ineligible"
  | "unconfigured"
  | "invalid";

export type DeliveryZoneRule = Readonly<{
  id: string;
  matchType: DeliveryRuleMatchType;
  normalizedPattern: string;
  decision: DeliveryRuleDecision;
  enabled: boolean;
  description?: string;
}>;

export type DeliveryEligibility = Readonly<{
  state: DeliveryEligibilityState;
  eligible: boolean;
  normalizedPostcode: string | null;
  outwardCode: string | null;
  matchedRuleId: string | null;
  deliveryChargePence: 0;
  message: string;
}>;

const AREA_PATTERN = /^(GIR|[A-PR-UWYZ][A-HK-Y]?)$/;
const OUTWARD_PATTERN =
  /^(GIR|[A-PR-UWYZ][0-9]{1,2}|[A-PR-UWYZ][A-HK-Y][0-9]{1,2}|[A-PR-UWYZ][0-9][A-HJKPSTUW]|[A-PR-UWYZ][A-HK-Y][0-9][ABEHMNPRVWXY])$/;
const SECTOR_PATTERN =
  /^(GIR0|([A-PR-UWYZ][0-9]{1,2}|[A-PR-UWYZ][A-HK-Y][0-9]{1,2}|[A-PR-UWYZ][0-9][A-HJKPSTUW]|[A-PR-UWYZ][A-HK-Y][0-9][ABEHMNPRVWXY])[0-9])$/;
const FULL_POSTCODE_PATTERN =
  /^(GIR0AA|([A-PR-UWYZ][0-9]{1,2}|[A-PR-UWYZ][A-HK-Y][0-9]{1,2}|[A-PR-UWYZ][0-9][A-HJKPSTUW]|[A-PR-UWYZ][A-HK-Y][0-9][ABEHMNPRVWXY])[0-9][ABD-HJLNP-UW-Z]{2})$/;
const DELIVERY_COVERAGE_UNAVAILABLE_MESSAGE =
  "Delivery coverage could not be confirmed. Please try again later or contact us.";
const FREE_DELIVERY_MESSAGE =
  "Free delivery is available. The normal target is 1–3 working days after order confirmation, with an estimated 3-hour delivery window.";

function compact(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function normalizeUkPostcode(value: string): string | null {
  // Syntax validation only: this does not prove that Royal Mail has allocated
  // or currently uses the postcode.
  const normalized = compact(value);
  if (!FULL_POSTCODE_PATTERN.test(normalized)) return null;
  return `${normalized.slice(0, -3)} ${normalized.slice(-3)}`;
}

export function getUkPostcodeArea(value: string): string | null {
  const postcode = normalizeUkPostcode(value);
  return postcode?.match(/^[A-Z]+/)?.[0] ?? null;
}

export function normalizeDeliveryRulePattern(
  matchType: DeliveryRuleMatchType,
  value: string,
): string | null {
  const normalized = compact(value);
  if (matchType === "area") {
    return AREA_PATTERN.test(normalized) ? normalized : null;
  }
  if (matchType === "outward") {
    return OUTWARD_PATTERN.test(normalized) ? normalized : null;
  }
  if (matchType === "sector") {
    return SECTOR_PATTERN.test(normalized) ? normalized : null;
  }
  const postcode = normalizeUkPostcode(value);
  return postcode ? postcode.replace(" ", "") : null;
}

export function formatDeliveryRulePattern(
  rule: Pick<DeliveryZoneRule, "matchType" | "normalizedPattern">,
): string {
  if (rule.matchType === "area" || rule.matchType === "outward") {
    return rule.normalizedPattern;
  }
  if (rule.matchType === "sector") {
    return `${rule.normalizedPattern.slice(0, -1)} ${rule.normalizedPattern.slice(-1)}`;
  }
  return `${rule.normalizedPattern.slice(0, -3)} ${rule.normalizedPattern.slice(-3)}`;
}

function ruleSpecificity(matchType: DeliveryRuleMatchType): number {
  if (matchType === "full_postcode") return 4;
  if (matchType === "sector") return 3;
  return matchType === "outward" ? 2 : 1;
}

function ruleMatches(
  rule: DeliveryZoneRule,
  outwardCode: string,
  sector: string,
  fullPostcode: string,
): boolean {
  if (rule.matchType === "area") {
    return rule.normalizedPattern === getUkPostcodeArea(fullPostcode);
  }
  if (rule.matchType === "outward") return rule.normalizedPattern === outwardCode;
  if (rule.matchType === "sector") return rule.normalizedPattern === sector;
  return rule.normalizedPattern === fullPostcode;
}

export function evaluateDeliveryPostcode(
  value: string,
  rules: readonly DeliveryZoneRule[] = [],
): DeliveryEligibility {
  const normalizedPostcode = normalizeUkPostcode(value);
  if (!normalizedPostcode) {
    return {
      state: "invalid",
      eligible: false,
      normalizedPostcode: null,
      outwardCode: null,
      matchedRuleId: null,
      deliveryChargePence: 0,
      message: "Enter a postcode in a valid UK format.",
    };
  }

  const outwardCode = normalizedPostcode.slice(0, -4);
  const fullPostcode = normalizedPostcode.replace(" ", "");
  const sector = fullPostcode.slice(0, -2);
  const enabledRules = rules.filter((rule) => rule.enabled);
  if (enabledRules.length === 0) {
    return {
      state: "unconfigured",
      eligible: false,
      normalizedPostcode,
      outwardCode,
      matchedRuleId: null,
      deliveryChargePence: 0,
      message: DELIVERY_COVERAGE_UNAVAILABLE_MESSAGE,
    };
  }

  const matchedRule = enabledRules
    .filter((rule) => ruleMatches(rule, outwardCode, sector, fullPostcode))
    .sort((left, right) => {
      const specificity =
        ruleSpecificity(right.matchType) - ruleSpecificity(left.matchType);
      if (specificity !== 0) return specificity;
      if (left.decision !== right.decision) return left.decision === "deny" ? -1 : 1;
      return left.id.localeCompare(right.id);
    })[0];

  if (!matchedRule || matchedRule.decision === "deny") {
    return {
      state: "ineligible",
      eligible: false,
      normalizedPostcode,
      outwardCode,
      matchedRuleId: matchedRule?.id ?? null,
      deliveryChargePence: 0,
      message:
        "This postcode is outside the approved delivery area. Please contact us to discuss delivery.",
    };
  }

  return {
    state: "eligible",
    eligible: true,
    normalizedPostcode,
    outwardCode,
    matchedRuleId: matchedRule.id,
    deliveryChargePence: 0,
    message: FREE_DELIVERY_MESSAGE,
  };
}

export function unavailableDeliveryEligibility(value: string): DeliveryEligibility {
  const normalizedPostcode = normalizeUkPostcode(value);
  return {
    state: normalizedPostcode ? "unavailable" : "invalid",
    eligible: false,
    normalizedPostcode,
    outwardCode: normalizedPostcode?.slice(0, -4) ?? null,
    matchedRuleId: null,
    deliveryChargePence: 0,
    message: normalizedPostcode
      ? "Delivery eligibility could not be confirmed. Please try again later."
      : "Enter a postcode in a valid UK format.",
  };
}

export function deliveryEligibilityFromDecision(
  postcode: string,
  decision: DeliveryPostcodeDecision,
): DeliveryEligibility {
  const normalizedPostcode = normalizeUkPostcode(postcode);
  if (!normalizedPostcode || decision === "invalid") {
    return evaluateDeliveryPostcode(postcode);
  }
  const outwardCode = normalizedPostcode.slice(0, -4);
  if (decision === "unconfigured") {
    return {
      state: "unconfigured",
      eligible: false,
      normalizedPostcode,
      outwardCode,
      matchedRuleId: null,
      deliveryChargePence: 0,
      message: DELIVERY_COVERAGE_UNAVAILABLE_MESSAGE,
    };
  }
  if (decision === "eligible") {
    return {
      state: "eligible",
      eligible: true,
      normalizedPostcode,
      outwardCode,
      matchedRuleId: null,
      deliveryChargePence: 0,
      message: FREE_DELIVERY_MESSAGE,
    };
  }
  return {
    state: "ineligible",
    eligible: false,
    normalizedPostcode,
    outwardCode,
    matchedRuleId: null,
    deliveryChargePence: 0,
    message:
      "This postcode is outside the approved delivery area. Please contact us to discuss delivery.",
  };
}

export async function resolveDeliveryEligibilityWithDecisionLoader(
  postcode: string,
  loadDecision: (
    normalizedPostcode: string,
  ) => Promise<DeliveryPostcodeDecision>,
): Promise<DeliveryEligibility> {
  const normalizedPostcode = normalizeUkPostcode(postcode);
  if (!normalizedPostcode) return evaluateDeliveryPostcode(postcode);
  try {
    return deliveryEligibilityFromDecision(
      normalizedPostcode,
      await loadDecision(normalizedPostcode.replace(" ", "")),
    );
  } catch {
    return unavailableDeliveryEligibility(postcode);
  }
}

export function calculateFloorHandlingCharge(
  floorNumber: number,
  hasSuitableWorkingLift: boolean,
): number {
  if (!Number.isSafeInteger(floorNumber) || floorNumber < 0 || floorNumber > 50) {
    throw new RangeError("Floor number must be an integer between 0 and 50.");
  }
  return floorNumber === 0 || hasSuitableWorkingLift ? 0 : floorNumber * 1_000;
}
