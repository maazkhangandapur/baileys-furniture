import type { Metadata } from "next";
import Link from "next/link";

import { BasketPage } from "@/components/basket/basket-page";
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
    <main className="bg-[#faf9f6] py-8 sm:py-12">
      <Container>
        <nav aria-label="Breadcrumb" className="mb-7 text-sm text-neutral-600">
          <Link href="/" className="underline decoration-stone-300 underline-offset-4">
            Home
          </Link>
          <span aria-hidden="true" className="mx-2">/</span>
          <span aria-current="page">Basket</span>
        </nav>
        <BasketPage />
      </Container>
    </main>
  );
}
