"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  parseDeliveryZoneRuleFormData,
  parseDeliveryZoneRuleId,
} from "@/lib/admin/delivery-zone-contract";
import {
  APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION,
  buildApprovedDeliveryAreaRuleInputs,
  inspectApprovedDeliveryAreaImport,
} from "@/lib/admin/approved-delivery-areas";
import { getDeliveryZoneAdminContext } from "@/lib/admin/delivery-zones.server";

const ADMIN_PATH = "/admin/delivery-zones/";

function finish(): never {
  revalidatePath(ADMIN_PATH);
  redirect(ADMIN_PATH);
}

export async function createDeliveryZoneRule(formData: FormData): Promise<void> {
  const { supabase } = await getDeliveryZoneAdminContext();
  const input = parseDeliveryZoneRuleFormData(formData);
  const { error } = await supabase.from("delivery_zone_rules").insert(input);
  if (error) throw new Error("The delivery rule could not be created.");
  finish();
}

export async function importApprovedDeliveryAreaRules(
  formData: FormData,
): Promise<void> {
  const { supabase } = await getDeliveryZoneAdminContext();
  if (
    formData.get("confirmation") !==
    APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION
  ) {
    throw new Error("The 30-area import was not explicitly confirmed.");
  }

  const { data: existingRules, error: readError } = await supabase
    .from("delivery_zone_rules")
    .select("id,match_type,normalized_pattern,decision,enabled");
  if (readError) {
    throw new Error("Existing delivery rules could not be checked safely.");
  }

  const preview = inspectApprovedDeliveryAreaImport(existingRules);
  const duplicateAreas = preview
    .filter((item) => item.duplicateRuleIds.length > 0)
    .map((item) => item.area);
  const conflictingAreas = preview
    .filter((item) => item.conflictingDenyRuleIds.length > 0)
    .map((item) => item.area);
  if (duplicateAreas.length > 0) {
    throw new Error(
      `Bulk import blocked by existing ALLOW rules for: ${duplicateAreas.join(", ")}.`,
    );
  }
  if (conflictingAreas.length > 0) {
    throw new Error(
      `Bulk import blocked by enabled DENY rules in: ${conflictingAreas.join(", ")}.`,
    );
  }

  // One multi-row INSERT is atomic in PostgreSQL. RLS and the audit trigger run
  // under this authenticated owner's session for every proposed rule.
  const inputs = buildApprovedDeliveryAreaRuleInputs();
  const { error: insertError } = await supabase
    .from("delivery_zone_rules")
    .insert(inputs);
  if (insertError) {
    throw new Error("No delivery rules were imported.");
  }
  finish();
}

export async function updateDeliveryZoneRule(formData: FormData): Promise<void> {
  const { supabase } = await getDeliveryZoneAdminContext();
  const ruleId = parseDeliveryZoneRuleId(formData.get("ruleId"));
  const input = parseDeliveryZoneRuleFormData(formData);
  const { error } = await supabase
    .from("delivery_zone_rules")
    .update(input)
    .eq("id", ruleId);
  if (error) throw new Error("The delivery rule could not be updated.");
  finish();
}

export async function toggleDeliveryZoneRule(formData: FormData): Promise<void> {
  const { supabase } = await getDeliveryZoneAdminContext();
  const ruleId = parseDeliveryZoneRuleId(formData.get("ruleId"));
  const enabled = formData.get("enabled") === "true";
  const { error } = await supabase
    .from("delivery_zone_rules")
    .update({ enabled })
    .eq("id", ruleId);
  if (error) throw new Error("The delivery rule could not be changed.");
  finish();
}

export async function deleteDeliveryZoneRule(formData: FormData): Promise<void> {
  const { supabase } = await getDeliveryZoneAdminContext();
  const ruleId = parseDeliveryZoneRuleId(formData.get("ruleId"));
  if (formData.get("confirmation") !== "DELETE") {
    throw new Error("Deletion was not confirmed.");
  }
  const { error } = await supabase
    .from("delivery_zone_rules")
    .delete()
    .eq("id", ruleId);
  if (error) throw new Error("The delivery rule could not be deleted.");
  finish();
}
