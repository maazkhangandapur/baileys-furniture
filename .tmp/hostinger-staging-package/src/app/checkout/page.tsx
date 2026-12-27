import type { Metadata } from "next";
import Link from "next/link";

import { GuestCheckout } from "@/components/checkout/guest-checkout";
import { Container } from "@/components/ui/container";
import {
  getPublicOrderProtectionConfig,
  isOrderPlacementEnabled,
} from "@/lib/orders/config.server";
import { absoluteSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Guest Checkout | Baileys Furniture",
  description: "Review delivery details and an authoritative order-price preview.",
  alternates: { canonical: absoluteSiteUrl("/checkout/") },
  robots: { index: false, follow: true },
};

export default function CheckoutPage() {
  const orderPlacementEnabled = isOrderPlacementEnabled();
  const orderProtection = orderPlacementEnabled
    ? getPublicOrderProtectionConfig()
    : null;
  return (
    <main className="bg-[#faf9f6] py-8 sm:py-12">
      <Container>
        <nav aria-label="Breadcrumb" className="mb-7 text-sm text-neutral-600">
          <Link href="/" className="underline decoration-stone-300 underline-offset-4">Home</Link>
          <span aria-hidden="true" className="mx-2">/</span>
          <Link href="/basket/" className="underline decoration-stone-300 underline-offset-4">Basket</Link>
          <span aria-hidden="true" className="mx-2">/</span>
          <span aria-current="page">Checkout</span>
        </nav>
        <GuestCheckout
          orderPlacementEnabled={orderPlacementEnabled}
          orderProtection={orderProtection}
        />
      </Container>
    </main>
  );
}
