import type { Metadata } from "next";

import { BasketPage } from "@/components/basket/basket-page";
import { Breadcrumbs } from "@/components/catalogue/breadcrumbs";
import { Container } from "@/components/ui/container";
import { absoluteSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Your Basket | Baileys Furniture",
  description: "Review your configured Baileys Furniture products.",
  alternates: { canonical: absoluteSiteUrl("/basket/") },
  robots: { index: false, follow: true },
};

export default function BasketRoute() {
  return (
    <main className="min-h-[80vh] bg-[#FAF7F2]">
      {/* British Heritage Green Top Header Band */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-8 text-[#FAF7F2] sm:py-10">
        <Container>
          <div className="mb-4">
            <Breadcrumbs
              items={[{ href: "/", label: "Home" }, { label: "Basket" }]}
              variant="dark"
            />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
            Secure Guest Basket
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
            Your Basket
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#DCD6CA]">
            Review your configured pieces, live availability, and delivery
            eligibility before proceeding to checkout.
          </p>
        </Container>
      </header>

      <section className="py-8 sm:py-12">
        <Container>
          <BasketPage />
        </Container>
      </section>
    </main>
  );
}
