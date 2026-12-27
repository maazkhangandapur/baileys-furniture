import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSessionButton } from "@/components/admin/admin-session-button";
import { DeliveryZoneDashboard } from "@/components/admin/delivery-zone-dashboard";
import { Container } from "@/components/ui/container";
import { AdminAuthorizationError } from "@/lib/admin/authorization";
import { listDeliveryZoneRulesForOwner } from "@/lib/admin/delivery-zones.server";

export const instant = false;

export const metadata: Metadata = {
  title: "Delivery Zones | Baileys Furniture Admin",
  robots: { index: false, follow: false },
};

export default async function DeliveryZonesAdminPage() {
  await connection();

  let rules;
  try {
    rules = await listDeliveryZoneRulesForOwner();
  } catch (error) {
    if (
      error instanceof AdminAuthorizationError &&
      error.code === "UNAUTHENTICATED"
    ) {
      redirect("/admin/login/");
    }
    const forbidden =
      error instanceof AdminAuthorizationError &&
      error.code === "NOT_AUTHORIZED";
    return (
      <main className="bg-[#faf9f6] py-12 sm:py-20">
        <Container>
          <div className="mx-auto max-w-2xl rounded-3xl border border-stone-200 bg-white p-7">
            <h1 className="text-3xl font-semibold text-neutral-950">
              {forbidden ? "Owner access is not configured" : "Administration unavailable"}
            </h1>
            <p className="mt-4 leading-7 text-neutral-600">
              {forbidden
                ? "This authenticated account is not present in the delivery-zone owner allowlist. No administrative data or mutations are available."
                : "The delivery-zone schema or authorization service is unavailable. No changes can be made."}
            </p>
            <div className="mt-6"><AdminSessionButton /></div>
          </div>
        </Container>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f6] pb-16">
      <AdminHeader activeTab="delivery-zones" />
      <main>
        <Container>
          <div className="mb-7">
            <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">Owner administration</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">Delivery zones</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">Manage exact allow and deny rules. The most specific enabled match wins; deny wins equal-specificity ties.</p>
          </div>
          {rules.length === 0 ? (
            <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No approved delivery rules exist. Checkout remains default-denied until the owner adds confirmed coverage.</p>
          ) : null}
          <DeliveryZoneDashboard rules={rules} />
        </Container>
      </main>
    </div>
  );
}
