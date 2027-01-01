import type { Metadata } from "next";
import { connection } from "next/server";

import { Breadcrumbs } from "@/components/catalogue/breadcrumbs";
import { OrderTrackingCard } from "@/components/orders/order-tracking-card";
import { Container } from "@/components/ui/container";
import {
  getPublicOrderTracking,
  type PublicTrackingResult,
} from "@/lib/orders/tracking.server";

export const instant = false;

export const metadata: Metadata = {
  title: "Track Your Order | Baileys Furniture",
  description:
    "Check live delivery progress and order confirmation details for your Baileys Furniture order.",
};

type TrackOrderPageProps = {
  searchParams: Promise<{
    ref?: string;
    postcode?: string;
  }>;
};

export default async function TrackOrderPage(props: TrackOrderPageProps) {
  await connection();
  const searchParams = await props.searchParams;
  const initialRef = searchParams.ref ? String(searchParams.ref).trim() : "";
  const initialPostcode = searchParams.postcode
    ? String(searchParams.postcode).trim()
    : "";

  let initialTracking: PublicTrackingResult | null = null;
  if (initialRef && initialPostcode) {
    try {
      initialTracking = await getPublicOrderTracking(
        initialRef,
        initialPostcode,
      );
    } catch {
      initialTracking = null;
    }
  }

  return (
    <main className="min-h-[80vh] bg-[#FAF7F2]">
      {/* British Heritage Green Top Header Band */}
      <header className="border-b border-[#C8A45D]/35 bg-[#192721] py-10 text-[#FAF7F2] sm:py-14">
        <Container>
          <div className="mx-auto max-w-3xl">
            <div className="mb-5">
              <Breadcrumbs
                items={[{ href: "/", label: "Home" }, { label: "Track Order" }]}
                variant="dark"
              />
            </div>

            <div className="text-center sm:text-left">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
                Customer Service
              </p>
              <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Track Your Order
              </h1>
              <div
                className="mx-auto mt-4 h-0.5 w-12 bg-[#C8A45D] sm:mx-0"
                aria-hidden="true"
              />
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#DCD6CA]">
                Check real-time updates on your furniture delivery, scheduled
                timeframes, and payment or collection details.
              </p>
            </div>
          </div>
        </Container>
      </header>

      <section className="py-10 sm:py-14">
        <Container>
          <OrderTrackingCard
            initialTracking={initialTracking}
            initialReference={initialRef}
            initialPostcode={initialPostcode}
          />
        </Container>
      </section>
    </main>
  );
}
