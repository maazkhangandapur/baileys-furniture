import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import {
  Breadcrumbs,
  buildCategoryBreadcrumbs,
} from "@/components/catalogue/breadcrumbs";
import { Container } from "@/components/ui/container";
import {
  getPublicCategories,
  getPublicCategoryProductsByPath,
  getPublicCategoryRoutes,
} from "@/lib/catalogue/repository";
import {
  categoryPathToSegments,
  categorySegmentsToPath,
} from "@/lib/catalogue/route-paths";
import { categoryMetadata } from "@/lib/seo/catalogue-metadata";

type CategoryPageProps = Readonly<{
  params: Promise<{ categoryPath: string[] }>;
}>;

const getCategoryPageData = cache(async (urlPath: string) => {
  const [listing, categories] = await Promise.all([
    getPublicCategoryProductsByPath(urlPath),
    getPublicCategories(),
  ]);

  if (!listing || listing.category.url_path !== urlPath) return null;

  return {
    ...listing,
    breadcrumbs: buildCategoryBreadcrumbs(listing.category, categories),
  };
});

export async function generateStaticParams() {
  const routes = await getPublicCategoryRoutes();
  const samples = [
    routes.find((route) => route.url_path.split("/").filter(Boolean).length === 1),
    routes.find((route) => route.url_path.split("/").filter(Boolean).length > 1),
  ].filter((route): route is NonNullable<typeof route> => Boolean(route));

  return samples.flatMap((route) => {
    const categoryPath = categoryPathToSegments(route.url_path);
    return categoryPath ? [{ categoryPath }] : [];
  });
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { categoryPath } = await params;
  const urlPath = categorySegmentsToPath(categoryPath);
  if (!urlPath) notFound();

  const data = await getCategoryPageData(urlPath);
  if (!data) notFound();
  return categoryMetadata(data.category);
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { categoryPath } = await params;
  const urlPath = categorySegmentsToPath(categoryPath);
  if (!urlPath) notFound();

  const data = await getCategoryPageData(urlPath);
  if (!data) notFound();

  const { category, items, breadcrumbs } = data;

  return (
    <article className="py-10 sm:py-14">
      <Container>
        <Breadcrumbs items={breadcrumbs} />

        <header className="mt-8 max-w-4xl">
          <p className="text-sm font-medium tracking-widest text-neutral-600 uppercase">
            {category.section}
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl">
            {category.h1 || category.label}
          </h1>
          {category.intro_copy ? (
            <p className="mt-5 whitespace-pre-line text-base leading-8 text-neutral-700 sm:text-lg">
              {category.intro_copy}
            </p>
          ) : null}
        </header>

        <section aria-labelledby="category-products" className="mt-12">
          <div className="flex items-end justify-between gap-4 border-b border-neutral-200 pb-4">
            <h2 id="category-products" className="text-2xl font-semibold text-neutral-950">
              Products
            </h2>
            <p className="text-sm text-neutral-600">
              {items.length} {items.length === 1 ? "product" : "products"}
            </p>
          </div>

          {items.length > 0 ? (
            <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map(({ product }) => (
                <li key={product.id}>
                  <Link
                    className="group flex h-full flex-col rounded-lg border border-neutral-200 p-5 transition hover:border-neutral-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-4"
                    href={product.canonical_path}
                  >
                    <p className="text-xs font-medium tracking-wider text-neutral-500 uppercase">
                      {product.subcategory_collection}
                    </p>
                    <h3 className="mt-2 text-xl font-semibold text-neutral-950 group-hover:underline group-hover:underline-offset-4">
                      {product.name}
                    </h3>
                    {product.short_description ? (
                      <p className="mt-3 line-clamp-4 text-sm leading-6 text-neutral-700">
                        {product.short_description}
                      </p>
                    ) : null}
                    <span className="mt-auto pt-5 text-sm font-medium text-neutral-950">
                      View product <span aria-hidden="true">→</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-lg border border-neutral-200 bg-neutral-50 p-6 text-neutral-700">
              No products are currently listed in this category.
            </p>
          )}
        </section>

        {category.below_grid_copy ? (
          <section className="mt-14 max-w-4xl border-t border-neutral-200 pt-10">
            <h2 className="text-2xl font-semibold text-neutral-950">
              About {category.label}
            </h2>
            <p className="mt-4 whitespace-pre-line leading-8 text-neutral-700">
              {category.below_grid_copy}
            </p>
          </section>
        ) : null}
      </Container>
    </article>
  );
}
