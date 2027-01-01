import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSessionButton } from "@/components/admin/admin-session-button";
import { OrdersDashboard } from "@/components/admin/orders-dashboard";
import { Container } from "@/components/ui/container";
import { AdminAuthorizationError } from "@/lib/admin/authorization";
import { listOrdersForOwner } from "@/lib/admin/orders.server";

export const instant = false;

export const metadata: Metadata = {
  title: "Orders | Baileys Furniture Admin",
  robots: { index: false, follow: false },
};

export default async function AdminOrdersPage() {
  await connection();

  let orders;
  try {
    orders = await listOrdersForOwner();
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
      <main className="min-h-screen bg-[#faf9f6] py-12 sm:py-20">
        <Container>
          <div className="mx-auto max-w-2xl rounded-3xl border border-stone-200 bg-white p-7 shadow-xs">
            <h1 className="text-3xl font-semibold text-neutral-950">
              {forbidden
                ? "Owner access is not configured"
                : "Orders administration unavailable"}
            </h1>
            <p className="mt-4 leading-7 text-neutral-600">
              {forbidden
                ? "This authenticated account is not present in the owner allowlist. Order data cannot be accessed."
                : "The orders database or authorization service is unavailable. Please check your connection and configuration."}
            </p>
            <div className="mt-6">
              <AdminSessionButton />
            </div>
          </div>
        </Container>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f6] pb-16">
      <AdminHeader activeTab="orders" />
      <main>
        <Container>
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-800">
              Store Management
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
              Customer Orders
            </h1>
            <p className="mt-2 text-sm text-neutral-600">
              Inspect incoming Stripe card &amp; digital wallet orders, delivery addresses, floor handling logistics, and line items.
            </p>
          </div>

          <OrdersDashboard orders={orders} />
        </Container>
      </main>
    </div>
  );
}
