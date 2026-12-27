import "server-only";

export type CatalogueSupabaseConfig = Readonly<{
  url: string;
  publishableKey: string;
}>;

let cachedConfig: CatalogueSupabaseConfig | undefined;

function requiredEnvironmentValue(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required Supabase environment variable: ${name}`);
  }

  return value;
}

function validateSupabaseUrl(value: string): string {
  let parsed: URL;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid URL");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must use HTTP or HTTPS");
  }

  return parsed.toString().replace(/\/$/, "");
}

export function getCatalogueSupabaseConfig(): CatalogueSupabaseConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const url = validateSupabaseUrl(
    requiredEnvironmentValue("NEXT_PUBLIC_SUPABASE_URL"),
  );
  const publishableKey = requiredEnvironmentValue(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  );

  if (publishableKey.length < 20) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not a valid publishable key",
    );
  }

  cachedConfig = Object.freeze({ url, publishableKey });
  return cachedConfig;
}

