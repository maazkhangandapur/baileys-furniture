import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import {
  Breadcrumbs,
  buildCategoryBreadcrumbs,
  type BreadcrumbItem,
} from "@/components/catalogue/breadcrumbs";
import { ProductConfigurator } from "@/components/catalogue/product-configurator";
import { Container } from "@/components/ui/container";
import {
  getProductDetail,
  getPublicCategories,
  getPublicProductRoutes,
} from "@/lib/catalogue/repository";
import { isCanonicalProductPath } from "@/lib/catalogue/route-paths";
import {
  createInitialConfigurationSelections,
  flattenSelectedOptionValueIds,
} from "@/lib/pricing/configuration-state";
import {
  buildProductConfiguration,
  priceProductConfiguration,
} from "@/lib/pricing/engine";
import { productMetadata } from "@/lib/seo/catalogue-metadata";

type ProductPageProps = Readonly<{
  params: Promise<{ slug: string }>;
}>;

// This database-backed dynamic route has an explicit loading boundary and is
// allowed to block while its cached catalogue detail resolves.
export const instant = false;

function splitSummary(value: string): string[] {
  return value
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean);
}

const getProductPageData = cache(async (slug: string) => {
  const [detail, categories] = await Promise.all([
    getProductDetail(slug),
    getPublicCategories(),
  ]);

  if (!detail || !isCanonicalProductPath(detail.product.canonical_path, slug)) {
    return null;
  }

  const primaryCategory = categories.find(
    (category) => category.id === detail.product.primary_category_id,
  );
  const breadcrumbs: BreadcrumbItem[] = primaryCategory
    ? buildCategoryBreadcrumbs(primaryCategory, categories).map((item) =>
        item.label === primaryCategory.label && !item.href
          ? { ...item, href: primaryCategory.url_path }
          : item,
      )
    : [{ href: "/", label: "Home" }];

  breadcrumbs.push({ label: detail.product.name });
  return { detail, breadcrumbs };
});

export async function generateStaticParams() {
  const routes = await getPublicProductRoutes();
  const firstRoute = routes[0];
  return firstRoute ? [{ slug: firstRoute.slug }] : [];
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductPageData(slug);
  if (!data) notFound();
  return productMetadata(data.detail.product);
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const data = await getProductPageData(slug);
  if (!data) notFound();

  const { detail, breadcrumbs } = data;
  const { product, fixedComponents } = detail;
  const features = splitSummary(product.key_features);
  const specifications = splitSummary(product.confirmed_specs);
  const configuration = buildProductConfiguration(detail);
  const initialSelections = createInitialConfigurationSelections(configuration);
  const initialQuote = priceProductConfiguration(detail, {
    productCode: product.product_code,
    selectedOptionValueIds: flattenSelectedOptionValueIds(
      configuration,
      initialSelections,
    ),
    quantity: 1,
  });

  return (
    <article className="bg-[#faf9f6] py-8 sm:py-12">
      <Container>
        <Breadcrumbs items={breadcrumbs} />

        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(22rem,0.92fr)] lg:gap-12">
          <div className="min-w-0">
            <div
              role="img"
              aria-label={`Product image placeholder for ${product.name}`}
              className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-3xl border border-stone-200 bg-[radial-gradient(circle_at_30%_25%,#f5efe3_0%,#e8e0d3_42%,#d8cec0_100%)]"
            >
              <div className="absolute inset-x-[12%] bottom-[18%] h-[26%] rounded-[45%_45%_18%_18%] bg-white/35 blur-sm" />
              <div className="relative max-w-xs px-8 text-center">
                <span className="mx-auto block h-px w-12 bg-stone-500/50" />
                <p className="mt-5 text-xs font-semibold tracking-[0.2em] text-stone-600 uppercase">
                  Product photography coming soon
                </p>
                <p className="mt-3 text-lg font-medium text-stone-800">
                  {product.name}
                </p>
              </div>
            </div>

            <header className="mt-8 max-w-3xl">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">
                  {product.subcategory_collection}
                </p>
                {product.availability === "out_of_stock" ? (
                  <span className="rounded-full bg-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700">
                    Currently unavailable
                  </span>
                ) : null}
              </div>
              <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl">
                {product.h1 || product.name}
              </h1>
              {product.short_description ? (
                <p className="mt-5 text-lg leading-8 text-neutral-700">
                  {product.short_description}
                </p>
              ) : null}
            </header>
          </div>

          <div className="min-w-0 lg:sticky lg:top-6">
            <ProductConfigurator
              configuration={configuration}
              initialQuote={initialQuote}
              canonicalPath={product.canonical_path}
            />
          </div>
        </div>

        <div className="mt-16 grid gap-8 border-t border-stone-200 pt-12 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.55fr)]">
          <div className="space-y-12">
            {product.full_description ? (
              <section aria-labelledby="description-heading">
                <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">
                  Product details
                </p>
                <h2
                  id="description-heading"
                  className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950"
                >
                  Description
                </h2>
                <p className="mt-5 max-w-3xl whitespace-pre-line text-base leading-8 text-neutral-700">
                  {product.full_description}
                </p>
              </section>
            ) : null}

            {features.length > 0 ? (
              <section aria-labelledby="features-heading">
                <h2
                  id="features-heading"
                  className="text-2xl font-semibold text-neutral-950"
                >
                  Key features
                </h2>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {features.map((feature) => (
                    <li
                      key={feature}
                      className="flex gap-3 rounded-xl border border-stone-200 bg-white p-4 text-sm leading-6 text-neutral-700"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-700"
                      />
                      {feature}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <aside className="space-y-6">
            {specifications.length > 0 ? (
              <section
                className="rounded-2xl border border-stone-200 bg-white p-6"
                aria-labelledby="specifications-heading"
              >
                <h2
                  id="specifications-heading"
                  className="text-lg font-semibold text-neutral-950"
                >
                  Confirmed specifications
                </h2>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-neutral-700">
                  {specifications.map((specification) => (
                    <li key={specification}>{specification}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {fixedComponents.length > 0 ? (
              <section
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6"
                aria-labelledby="components-heading"
              >
                <h2
                  id="components-heading"
                  className="text-lg font-semibold text-neutral-950"
                >
                  Included at no extra charge
                </h2>
                <ul className="mt-4 space-y-3 text-sm leading-6 text-neutral-700">
                  {fixedComponents.map((component) => (
                    <li key={component.id} className="flex gap-3">
                      <span
                        aria-hidden="true"
                        className="font-semibold text-emerald-700"
                      >
                        ✓
                      </span>
                      {component.component}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </aside>
        </div>
      </Container>
    </article>
  );
}
