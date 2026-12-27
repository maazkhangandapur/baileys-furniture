import {
  normalizeDeliveryRulePattern,
  type DeliveryRuleDecision,
  type DeliveryRuleMatchType,
} from "../checkout/delivery.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type DeliveryZoneRuleInput = Readonly<{
  match_type: DeliveryRuleMatchType;
  normalized_pattern: string;
  decision: DeliveryRuleDecision;
  enabled: boolean;
  description: string;
  notes: string | null;
}>;

export class InvalidDeliveryZoneRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDeliveryZoneRuleError";
  }
}

export function parseDeliveryZoneRuleId(value: FormDataEntryValue | null): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new InvalidDeliveryZoneRuleError("The delivery rule identifier is invalid.");
  }
  return value;
}

export function parseDeliveryZoneRuleFormData(
  formData: FormData,
): DeliveryZoneRuleInput {
  const rawMatchType = formData.get("matchType");
  const rawDecision = formData.get("decision");
  if (
    rawMatchType !== "area" &&
    rawMatchType !== "outward" &&
    rawMatchType !== "sector" &&
    rawMatchType !== "full_postcode"
  ) {
    throw new InvalidDeliveryZoneRuleError("Choose a supported match type.");
  }
  if (rawDecision !== "allow" && rawDecision !== "deny") {
    throw new InvalidDeliveryZoneRuleError("Choose allow or deny.");
  }
  const rawPattern = formData.get("pattern");
  const normalizedPattern =
    typeof rawPattern === "string"
      ? normalizeDeliveryRulePattern(rawMatchType, rawPattern)
      : null;
  if (!normalizedPattern) {
    throw new InvalidDeliveryZoneRuleError(
      "Enter a postcode area, outward district, sector, or full postcode in a valid UK format.",
    );
  }
  const rawDescription = formData.get("description");
  const description =
    typeof rawDescription === "string" ? rawDescription.trim() : "";
  if (description.length < 1 || description.length > 200) {
    throw new InvalidDeliveryZoneRuleError(
      "Description must contain between 1 and 200 characters.",
    );
  }
  const rawNotes = formData.get("notes");
  const notes = typeof rawNotes === "string" ? rawNotes.trim() : "";
  if (notes.length > 2_000) {
    throw new InvalidDeliveryZoneRuleError(
      "Notes must contain no more than 2,000 characters.",
    );
  }
  return {
    match_type: rawMatchType,
    normalized_pattern: normalizedPattern,
    decision: rawDecision,
    enabled: formData.get("enabled") === "on",
    description,
    notes: notes || null,
  };
}
