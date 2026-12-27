import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { getCatalogueSupabaseConfig } from "./catalogue-env";

/**
 * Creates an anonymous, stateless client for public catalogue reads.
 *
 * The publishable key intentionally keeps every query behind the database's
 * anon RLS policies. This client has no cookie storage and no auth session.
 */
export function createCatalogueClient(): SupabaseClient<Database> {
  const { url, publishableKey } = getCatalogueSupabaseConfig();

  return createClient<Database>(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}

