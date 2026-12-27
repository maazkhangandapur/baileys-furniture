import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSessionButton } from "@/components/admin/admin-session-button";
import { NewProductForm } from "@/components/admin/new-product-form";
import { Container } from "@/components/ui/container";
import { AdminAuthorizationError } from "@/lib/admin/authorization";
import { listCategoriesAndCompanionsForAdmin } from "@/lib/admin/catalogue-mutations.server";

export const instant = false;

export const metadata: Metadata = {
  title: "Create New Product | Baileys Furniture Admin",
  robots: { index: false, follow: false },
};

export default async function AdminNewProductPage() {
  await connection();

  let categories;
  try {
    const result = await listCategoriesAndCompanionsForAdmin();
    categories = result.categories;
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
                : "Product creation unavailable"}
            </h1>
            <p className="mt-4 leading-7 text-neutral-600">
              {forbidden
                ? "This authenticated account is not present in the owner allowlist."
                : "The catalogue database or authorization service is unavailable."}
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
    <div className="min-h-screen bg-[#FAF7F2] pb-20">
      <AdminHeader activeTab="catalogue" />
      <main>
        <Container>
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Link
                href="/admin/catalogue/"
                className="text-xs font-semibold text-[#8C5E35] hover:underline"
              >
                ← Back to Catalogue
              </Link>
              <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#1A1816]">
                Create New Product
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[#5C5751]">
                Create the base catalogue product, category listings, and
                starting prices. After creation you can configure colours,
                variants, add-ons, FAQs, SEO, and upload photos.
              </p>
            </div>
          </div>

          <NewProductForm categories={categories} />
        </Container>
      </main>
    </div>
  );
}
