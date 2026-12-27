import type { GuestCheckoutDetails } from "./contract.ts";

export type GuestField = keyof GuestCheckoutDetails;
export type GuestFieldErrors = Partial<Record<GuestField, string>>;

export type ValidatedGuestDetails = Readonly<{
  valid: boolean;
  errors: GuestFieldErrors;
  normalizedMobile: string | null;
}>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeUkMobile(value: string): string | null {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (/^07[0-9]{9}$/.test(compact)) return `+44${compact.slice(1)}`;
  if (/^\+447[0-9]{9}$/.test(compact)) return compact;
  return null;
}

export function validateGuestDetails(
  guest: GuestCheckoutDetails,
): ValidatedGuestDetails {
  const errors: GuestFieldErrors = {};
  if (guest.fullName.trim().length < 2) errors.fullName = "Enter your full name.";
  if (!EMAIL_PATTERN.test(guest.email.trim())) errors.email = "Enter a valid email address.";
  const normalizedMobile = normalizeUkMobile(guest.mobile);
  if (!normalizedMobile) errors.mobile = "Enter a valid UK mobile number.";
  if (guest.addressLine1.trim().length < 2) {
    errors.addressLine1 = "Enter the delivery address.";
  }
  if (guest.townCity.trim().length < 2) errors.townCity = "Enter the town or city.";
  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedMobile,
  };
}
