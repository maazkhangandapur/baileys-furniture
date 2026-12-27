import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import { getOrderBackendConfig } from "./config.server";

let cachedClient: SupabaseClient<Database> | undefined;

export function createOrderBackendClient(): SupabaseClient<Database> {
  if (cachedClient) return cachedClient;
  const { supabaseUrl, serviceRoleKey } = getOrderBackendConfig();
  cachedClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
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
  return cachedClient;
}
