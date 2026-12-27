import type { Metadata } from "next";
import { connection } from "next/server";

import { SiteShell } from "@/components/layout/site-shell";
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
    "Check live delivery progress and Cash on Delivery details for your Baileys Furniture order.",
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
    <SiteShell>
      <div className="bg-[#faf9f6] py-12 sm:py-16">
        <Container>
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-800">
              Customer Service
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl">
              Track Your Order
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-neutral-600">
              Check real-time updates on your furniture delivery, scheduled
              timeframes, and cash-on-delivery collection details.
            </p>
          </div>

          <OrderTrackingCard
            initialTracking={initialTracking}
            initialReference={initialRef}
            initialPostcode={initialPostcode}
          />
        </Container>
      </div>
    </SiteShell>
  );
}
