import { AdminAuthorizationError } from "./authorization.ts";

const SAFE_ADMIN_ERROR_PREFIXES = [
  "Invalid ",
  "Order not found",
  "Cannot transition order from",
  "Cannot issue Stripe refund",
  "Price must be",
  "Availability must be",
  "COD eligibility must be",
  "Base price must be",
  "Tier prices must be",
  "Cannot compute minimum price",
  "Adjustment must be",
  "Unsupported image format",
  "Image file",
  "Product image not found",
  "Product ",
  "Primary category",
  "Option ",
  "Size tier",
  "Chair count",
  "Material ",
  "Bed add-on",
  "Wardrobe add-on",
  "Pricing basis",
  "Slug ",
  "Slug already in use",
  "Failed to allocate",
] as const;

/**
 * Sanitizes thrown errors in admin Server Actions so expected domain validation
 * and authorization messages remain helpful while raw Postgres, Supabase SDK,
 * or Stripe internals are never leaked to the client UI.
 */
export function toSafeAdminActionError(
  error: unknown,
  fallbackMessage: string,
): string {
  if (error instanceof AdminAuthorizationError) {
    return error.message;
  }

  if (!(error instanceof Error)) {
    return fallbackMessage;
  }

  const message = error.message.trim();
  if (!message) {
    return fallbackMessage;
  }

  if (
    message.startsWith("Stripe refund failed (") &&
    message.endsWith("Order was not cancelled.")
  ) {
    return "Stripe refund failed. Order was not cancelled.";
  }

  if (message.startsWith("Product not found:")) {
    return "The requested product could not be found.";
  }

  if (SAFE_ADMIN_ERROR_PREFIXES.some((prefix) => message.startsWith(prefix))) {
    return message;
  }

  return fallbackMessage;
}
