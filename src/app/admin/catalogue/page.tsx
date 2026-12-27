import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSessionButton } from "@/components/admin/admin-session-button";
import { CatalogueDashboard } from "@/components/admin/catalogue-dashboard";
import { Container } from "@/components/ui/container";
import { AdminAuthorizationError } from "@/lib/admin/authorization";
import { listProductsForOwner } from "@/lib/admin/catalogue.server";
import { getStorefrontNavigationTree } from "@/lib/catalogue/navigation";

export const instant = false;

export const metadata: Metadata = {
  title: "Catalogue | Baileys Furniture Admin",
  robots: { index: false, follow: false },
};

export default async function AdminCataloguePage() {
  await connection();

  let products;
  try {
    products = await listProductsForOwner();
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
                : "Catalogue administration unavailable"}
            </h1>
            <p className="mt-4 leading-7 text-neutral-600">
              {forbidden
                ? "This authenticated account is not present in the owner allowlist. Product catalogue data cannot be accessed."
                : "The catalogue database or authorization service is unavailable. Please check your connection and configuration."}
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
      <AdminHeader activeTab="catalogue" />
      <main>
        <Container>
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-800">
              Store Management
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
              Product Catalogue
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600">
              Manage live base prices, stock availability, and cash-on-delivery
              eligibility. Updates take effect immediately on the storefront via
              instant cache revalidation.
            </p>
          </div>

          <CatalogueDashboard
            products={products}
            navigationTree={getStorefrontNavigationTree()}
          />
        </Container>
      </main>
    </div>
  );
}
