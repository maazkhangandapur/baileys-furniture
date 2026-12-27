"use server";

import { revalidatePath } from "next/cache";

import {
  APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION,
  buildApprovedDeliveryAreaRuleInputs,
  inspectApprovedDeliveryAreaImport,
} from "@/lib/admin/approved-delivery-areas";
import { AdminAuthorizationError } from "@/lib/admin/authorization";
import {
  InvalidDeliveryZoneRuleError,
  parseDeliveryZoneRuleFormData,
  parseDeliveryZoneRuleId,
} from "@/lib/admin/delivery-zone-contract";
import { getDeliveryZoneAdminContext } from "@/lib/admin/delivery-zones.server";

const ADMIN_PATH = "/admin/delivery-zones/";

export type DeliveryZoneActionState = Readonly<{
  error?: string;
  success?: boolean;
  message?: string;
}>;

function toActionError(
  error: unknown,
  fallbackMessage: string,
): DeliveryZoneActionState {
  if (
    error instanceof InvalidDeliveryZoneRuleError ||
    error instanceof AdminAuthorizationError
  ) {
    return { success: false, error: error.message };
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  ) {
    return {
      success: false,
      error:
        "A delivery rule with this match type and postcode pattern already exists.",
    };
  }
  return { success: false, error: fallbackMessage };
}

export async function createDeliveryZoneRule(
  _prevState: DeliveryZoneActionState,
  formData: FormData,
): Promise<DeliveryZoneActionState> {
  try {
    const { supabase } = await getDeliveryZoneAdminContext();
    const input = parseDeliveryZoneRuleFormData(formData);
    const { error } = await supabase.from("delivery_zone_rules").insert(input);
    if (error) {
      return toActionError(error, "The delivery rule could not be created.");
    }
    revalidatePath(ADMIN_PATH);
    return { success: true, message: "Delivery rule added." };
  } catch (error) {
    return toActionError(error, "The delivery rule could not be created.");
  }
}

export async function importApprovedDeliveryAreaRules(
  _prevState: DeliveryZoneActionState,
  formData: FormData,
): Promise<DeliveryZoneActionState> {
  try {
    const { supabase } = await getDeliveryZoneAdminContext();
    if (
      formData.get("confirmation") !==
      APPROVED_DELIVERY_AREA_IMPORT_CONFIRMATION
    ) {
      return {
        success: false,
        error: "The 30-area import was not explicitly confirmed.",
      };
    }

    const { data: existingRules, error: readError } = await supabase
      .from("delivery_zone_rules")
      .select("id,match_type,normalized_pattern,decision,enabled");
    if (readError) {
      return {
        success: false,
        error: "Existing delivery rules could not be checked safely.",
      };
    }

    const preview = inspectApprovedDeliveryAreaImport(existingRules);
    const duplicateAreas = preview
      .filter((item) => item.duplicateRuleIds.length > 0)
      .map((item) => item.area);
    const conflictingAreas = preview
      .filter((item) => item.conflictingDenyRuleIds.length > 0)
      .map((item) => item.area);
    if (duplicateAreas.length > 0) {
      return {
        success: false,
        error: `Bulk import blocked by existing ALLOW rules for: ${duplicateAreas.join(", ")}.`,
      };
    }
    if (conflictingAreas.length > 0) {
      return {
        success: false,
        error: `Bulk import blocked by enabled DENY rules in: ${conflictingAreas.join(", ")}.`,
      };
    }

    // One multi-row INSERT is atomic in PostgreSQL. RLS and the audit trigger run
    // under this authenticated owner's session for every proposed rule.
    const inputs = buildApprovedDeliveryAreaRuleInputs();
    const { error: insertError } = await supabase
      .from("delivery_zone_rules")
      .insert(inputs);
    if (insertError) {
      return toActionError(insertError, "No delivery rules were imported.");
    }
    revalidatePath(ADMIN_PATH);
    return {
      success: true,
      message: "Imported 30 approved area-level ALLOW rules.",
    };
  } catch (error) {
    return toActionError(error, "No delivery rules were imported.");
  }
}

export async function updateDeliveryZoneRule(
  _prevState: DeliveryZoneActionState,
  formData: FormData,
): Promise<DeliveryZoneActionState> {
  try {
    const { supabase } = await getDeliveryZoneAdminContext();
    const ruleId = parseDeliveryZoneRuleId(formData.get("ruleId"));
    const input = parseDeliveryZoneRuleFormData(formData);
    const { error } = await supabase
      .from("delivery_zone_rules")
      .update(input)
      .eq("id", ruleId);
    if (error) {
      return toActionError(error, "The delivery rule could not be updated.");
    }
    revalidatePath(ADMIN_PATH);
    return { success: true, message: "Delivery rule updated." };
  } catch (error) {
    return toActionError(error, "The delivery rule could not be updated.");
  }
}

export async function toggleDeliveryZoneRule(
  _prevState: DeliveryZoneActionState,
  formData: FormData,
): Promise<DeliveryZoneActionState> {
  try {
    const { supabase } = await getDeliveryZoneAdminContext();
    const ruleId = parseDeliveryZoneRuleId(formData.get("ruleId"));
    const enabled = formData.get("enabled") === "true";
    const { error } = await supabase
      .from("delivery_zone_rules")
      .update({ enabled })
      .eq("id", ruleId);
    if (error) {
      return toActionError(error, "The delivery rule could not be changed.");
    }
    revalidatePath(ADMIN_PATH);
    return {
      success: true,
      message: enabled ? "Rule enabled." : "Rule disabled.",
    };
  } catch (error) {
    return toActionError(error, "The delivery rule could not be changed.");
  }
}

export async function deleteDeliveryZoneRule(
  _prevState: DeliveryZoneActionState,
  formData: FormData,
): Promise<DeliveryZoneActionState> {
  try {
    const { supabase } = await getDeliveryZoneAdminContext();
    const ruleId = parseDeliveryZoneRuleId(formData.get("ruleId"));
    if (formData.get("confirmation") !== "DELETE") {
      return { success: false, error: "Deletion was not confirmed." };
    }
    const { error } = await supabase
      .from("delivery_zone_rules")
      .delete()
      .eq("id", ruleId);
    if (error) {
      return toActionError(error, "The delivery rule could not be deleted.");
    }
    revalidatePath(ADMIN_PATH);
    return { success: true, message: "Delivery rule deleted." };
  } catch (error) {
    return toActionError(error, "The delivery rule could not be deleted.");
  }
}
