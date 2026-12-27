import type { DeliveryZoneRuleRow } from "@/types/database";

export const APPROVED_DELIVERY_AREAS = [
  "AL",
  "BR",
  "CM",
  "CR",
  "CT",
  "DA",
  "E",
  "EC",
  "EN",
  "GU",
  "HA",
  "HP",
  "IG",
  "KT",
  "ME",
  "N",
  "NW",
  "RG",
  "RH",
  "RM",
  "SE",
  "SG",
  "SL",
  "SM",
  "SS",
  "SW",
  "TW",
  "UB",
  "W",
  "WD",
] as const;

export const APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION =
  "IMPORT 30 AREA RULES";

type ImportInspectionRule = Pick<
  DeliveryZoneRuleRow,
  "id" | "match_type" | "normalized_pattern" | "decision" | "enabled"
>;

export type ApprovedDeliveryAreaImportPreview = Readonly<{
  area: (typeof APPROVED_DELIVERY_AREAS)[number];
  duplicateRuleIds: readonly string[];
  conflictingDenyRuleIds: readonly string[];
}>;

function ruleArea(normalizedPattern: string): string | null {
  return normalizedPattern.match(/^[A-Z]+/)?.[0] ?? null;
}

export function inspectApprovedDeliveryAreaImport(
  rules: readonly ImportInspectionRule[],
): readonly ApprovedDeliveryAreaImportPreview[] {
  return APPROVED_DELIVERY_AREAS.map((area) => ({
    area,
    duplicateRuleIds: rules
      .filter(
        (rule) =>
          rule.match_type === "area" &&
          rule.normalized_pattern === area &&
          rule.decision === "allow",
      )
      .map((rule) => rule.id),
    conflictingDenyRuleIds: rules
      .filter(
        (rule) =>
          rule.enabled &&
          rule.decision === "deny" &&
          ruleArea(rule.normalized_pattern) === area,
      )
      .map((rule) => rule.id),
  }));
}

export function buildApprovedDeliveryAreaRuleInputs() {
  return APPROVED_DELIVERY_AREAS.map((area) => ({
    match_type: "area" as const,
    normalized_pattern: area,
    decision: "allow" as const,
    enabled: true,
    description: `Full ${area} postcode area`,
    notes:
      "Phase 5B.2 owner-finalized full-area coverage. No map boundary, distance limit, or margin restriction.",
  }));
}
