import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  authorizeDeliveryZoneAdmin,
  type AuthenticatedAdminUser,
} from "./authorization";

export async function getDeliveryZoneAdminContext() {
  const supabase = await createClient();
  const user = await authorizeDeliveryZoneAdmin({
    async getAuthenticatedUser(): Promise<AuthenticatedAdminUser | null> {
      const { data, error } = await supabase.auth.getUser();
      if (error) return null;
      return data.user ? { id: data.user.id } : null;
    },
    async isConfiguredOwner(): Promise<boolean> {
      const { data, error } = await supabase.rpc("is_delivery_zone_owner");
      if (error) throw error;
      return data === true;
    },
  });
  return { supabase, user };
}

export async function listDeliveryZoneRulesForOwner() {
  const { supabase } = await getDeliveryZoneAdminContext();
  const { data, error } = await supabase
    .from("delivery_zone_rules")
    .select(
      "id,match_type,normalized_pattern,decision,enabled,description,notes,created_by,updated_by,created_at,updated_at",
    )
    .order("normalized_pattern")
    .order("decision");
  if (error) throw new Error("Delivery rules could not be loaded.");
  return data;
}
