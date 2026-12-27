import "server-only";

import { Resend } from "resend";

let resendInstance: Resend | null = null;

export function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  if (!resendInstance) {
    resendInstance = new Resend(apiKey);
  }
  return resendInstance;
}

export function getEmailFrom(): string {
  const configured = process.env.EMAIL_FROM?.trim();
  if (configured) {
    return configured;
  }
  return "Baileys Furniture <orders@baileysfurniture.co.uk>";
}

export function getAppUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    "https://baileysfurniture.co.uk";
  return configured.replace(/\/+$/, "");
}
