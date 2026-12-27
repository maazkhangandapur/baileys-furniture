import type { Metadata } from "next";
import { Suspense } from "react";

import { Breadcrumbs } from "@/components/catalogue/breadcrumbs";
import { GuestCheckout } from "@/components/checkout/guest-checkout";
import { Container } from "@/components/ui/container";
import type { GuestCheckoutDetails } from "@/lib/checkout/contract";
import {
  getPublicOrderProtectionConfig,
  isOrderPlacementEnabled,
  type PublicOrderProtectionConfig,
} from "@/lib/orders/config.server";
import { getCustomerCheckoutDefaults } from "@/lib/orders/customer-orders.server";
import { absoluteSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Guest Checkout | Baileys Furniture",
  description: "Review delivery details and an authoritative order-price preview.",
  alternates: { canonical: absoluteSiteUrl("/checkout/") },
  robots: { index: false, follow: true },
};

async function CheckoutContent({
  orderPlacementEnabled,
  orderProtection,
  turnstileBypass,
}: Readonly<{
  orderPlacementEnabled: boolean;
  orderProtection: PublicOrderProtectionConfig | null;
  turnstileBypass: boolean;
}>) {
  let initialGuest: Partial<GuestCheckoutDetails> | undefined;
  let isAuthenticated = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      isAuthenticated = true;
      initialGuest = await getCustomerCheckoutDefaults(supabase, user);
    }
  } catch {
    // Gracefully fall back to guest checkout if session lookup fails
  }

  return (
    <GuestCheckout
      orderPlacementEnabled={orderPlacementEnabled}
      orderProtection={orderProtection}
      turnstileBypass={turnstileBypass}
      initialGuest={initialGuest}
      isAuthenticated={isAuthenticated}
    />
  );
}

export default function CheckoutPage() {
  const orderPlacementEnabled = isOrderPlacementEnabled();
  const orderProtection = orderPlacementEnabled
    ? getPublicOrderProtectionConfig()
    : null;
  const turnstileBypass =
    process.env.NODE_ENV === "development" ||
    process.env.TURNSTILE_BYPASS_DEV === "true" ||
    process.env.NEXT_PUBLIC_TURNSTILE_BYPASS_DEV === "true";

  return (
    <main className="min-h-[80vh] bg-[#FAF7F2]">
      {/* British Heritage Green Top Header Band */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-8 text-[#FAF7F2] sm:py-10">
        <Container>
          <div className="mb-4">
            <Breadcrumbs
              items={[
                { href: "/", label: "Home" },
                { href: "/basket/", label: "Basket" },
                { label: "Checkout" },
              ]}
              variant="dark"
            />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
            Protected UK Checkout
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Checkout &amp; Delivery
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#DCD6CA]">
            Enter your delivery details for instant postcode eligibility,
            authoritative server totals, and Card or Cash on Delivery payment.
          </p>
        </Container>
      </header>

      <section className="py-8 sm:py-12">
        <Container>
          <Suspense
            fallback={
              <p className="rounded-3xl border border-[#D5CEC2] bg-white p-8 text-sm text-[#3D3832]">
                Loading checkout…
              </p>
            }
          >
            <CheckoutContent
              orderPlacementEnabled={orderPlacementEnabled}
              orderProtection={orderProtection}
              turnstileBypass={turnstileBypass}
            />
          </Suspense>
        </Container>
      </section>
    </main>
  );
}
