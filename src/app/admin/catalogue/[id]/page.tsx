import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { AdminHeader } from "@/components/admin/admin-header";
import { AdminSessionButton } from "@/components/admin/admin-session-button";
import { ProductConfigurationBuilder } from "@/components/admin/product-configuration-builder";
import { ProductEditorForm } from "@/components/admin/product-editor-form";
import { Container } from "@/components/ui/container";
import { AdminAuthorizationError } from "@/lib/admin/authorization";
import { getProductForEditor } from "@/lib/admin/catalogue.server";
import {
  getProductConfigurationForEditor,
  listCategoriesAndCompanionsForAdmin,
} from "@/lib/admin/catalogue-mutations.server";
import { getPublicInternalLinkDirectory } from "@/lib/catalogue/repository";

export const instant = false;

export const metadata: Metadata = {
  title: "Edit Product & SEO | Baileys Furniture Admin",
  robots: { index: false, follow: false },
};

type AdminProductEditorPageProps = Readonly<{
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ created?: string }>;
}>;

export default async function AdminProductEditorPage({
  params,
  searchParams,
}: AdminProductEditorPageProps) {
  await connection();
  const { id } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const justCreated = resolvedSearchParams.created === "1";

  let data;
  try {
    data = await getProductForEditor(id);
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
                : "Product editor unavailable"}
            </h1>
            <p className="mt-4 leading-7 text-neutral-600">
              {forbidden
                ? "This authenticated account is not present in the owner allowlist. Product data cannot be accessed."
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

  if (!data) {
    notFound();
  }

  const [allLinkTargets, initialConfig, adminChoices] = await Promise.all([
    getPublicInternalLinkDirectory().catch(() => []),
    getProductConfigurationForEditor(data.product.id),
    listCategoriesAndCompanionsForAdmin().catch(() => ({
      categories: [],
      companions: [],
    })),
  ]);
  const availableLinkTargets = allLinkTargets.filter(
    (entry) => entry.path !== data.product.canonical_path,
  );

  return (
    <main className="min-h-screen bg-[#FAF7F2] pb-20">
      <AdminHeader activeTab="catalogue" />
      <Container className="mt-6 space-y-6">
        {justCreated && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-900 shadow-xs"
          >
            Product created ({data.product.product_code}). Configure variants,
            SEO/copy, and upload product photos below.
          </div>
        )}

        <ProductEditorForm
          initialProduct={data.product}
          initialImages={data.images}
          optionValues={data.optionValues}
          availableLinkTargets={availableLinkTargets}
          variantsPanel={
            <ProductConfigurationBuilder
              productId={data.product.id}
              initialConfig={initialConfig}
              companions={adminChoices.companions}
              embedded
            />
          }
        />
      </Container>
    </main>
  );
}
