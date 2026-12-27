"use server";

import { revalidatePath } from "next/cache";

import { normalizeUkPostcode } from "@/lib/checkout/delivery";
import { normalizeUkMobile } from "@/lib/checkout/guest";
import { createClient } from "@/lib/supabase/server";

export type UpdateCustomerDeliveryAddressInput = {
  addressLine1: string;
  addressLine2?: string;
  townCity: string;
  postcode: string;
  phone?: string;
};

export type UpdateCustomerDeliveryAddressResult =
  | { ok: true }
  | { ok: false; error: string };

export async function updateCustomerDeliveryAddress(
  formData: UpdateCustomerDeliveryAddressInput,
): Promise<UpdateCustomerDeliveryAddressResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { ok: false, error: "Unauthorized" };
    }

    const cleanAddressLine1 = formData.addressLine1.trim();
    if (cleanAddressLine1.length < 2) {
      return {
        ok: false,
        error: "Please enter your street address (at least 2 characters).",
      };
    }

    const cleanAddressLine2 = formData.addressLine2?.trim() || null;

    const cleanTownCity = formData.townCity.trim();
    if (cleanTownCity.length < 2) {
      return {
        ok: false,
        error: "Please enter a valid town or city.",
      };
    }

    const normalizedPostcode = normalizeUkPostcode(formData.postcode);
    if (!normalizedPostcode) {
      return {
        ok: false,
        error: "Please enter a valid UK postcode (e.g. SW1A 1AA).",
      };
    }

    const phoneProvided = formData.phone !== undefined;
    let normalizedPhone: string | null = null;
    if (phoneProvided) {
      const trimmedPhone = formData.phone?.trim() ?? "";
      if (trimmedPhone.length > 0) {
        const parsedMobile = normalizeUkMobile(trimmedPhone);
        if (!parsedMobile) {
          return {
            ok: false,
            error:
              "Please enter a valid UK mobile number (e.g. 07123 456789 or +447123456789).",
          };
        }
        normalizedPhone = parsedMobile;
      }
    }

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("first_name, last_name, phone")
      .eq("id", user.id)
      .maybeSingle();

    const metaFirst =
      typeof user.user_metadata?.first_name === "string"
        ? user.user_metadata.first_name.trim()
        : "";
    const metaLast =
      typeof user.user_metadata?.last_name === "string"
        ? user.user_metadata.last_name.trim()
        : "";

    const firstName = existingProfile?.first_name?.trim() || metaFirst || "Valued";
    const lastName = existingProfile?.last_name?.trim() || metaLast || "Customer";
    const resolvedPhone = phoneProvided
      ? normalizedPhone
      : existingProfile?.phone ?? null;

    const { error: upsertError } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        first_name: firstName,
        last_name: lastName,
        phone: resolvedPhone,
        address_line_1: cleanAddressLine1,
        address_line_2: cleanAddressLine2,
        town_city: cleanTownCity,
        postcode: normalizedPostcode,
      },
      { onConflict: "id" },
    );

    if (upsertError) {
      if (upsertError.code === "42501" && existingProfile) {
        const { error: updateError } = await supabase
          .from("profiles")
          .update({
            phone: resolvedPhone,
            address_line_1: cleanAddressLine1,
            address_line_2: cleanAddressLine2,
            town_city: cleanTownCity,
            postcode: normalizedPostcode,
          })
          .eq("id", user.id);

        if (updateError) {
          return {
            ok: false,
            error:
              "Unable to save your delivery details right now. Please try again.",
          };
        }
      } else {
        return {
          ok: false,
          error:
            "Unable to save your delivery details right now. Please try again.",
        };
      }
    }

    revalidatePath("/account/");
    revalidatePath("/checkout/");

    return { ok: true };
  } catch {
    return {
      ok: false,
      error:
        "An unexpected error occurred while saving your delivery details. Please try again.",
    };
  }
}
