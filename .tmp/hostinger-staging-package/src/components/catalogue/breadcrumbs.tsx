import Link from "next/link";

import type { CategoryRow } from "@/types/database";

export type BreadcrumbItem = Readonly<{
  href?: string;
  label: string;
}>;

type BreadcrumbsProps = Readonly<{
  items: readonly BreadcrumbItem[];
}>;

export function buildCategoryBreadcrumbs(
  category: CategoryRow,
  categories: readonly CategoryRow[],
): BreadcrumbItem[] {
  const byId = new Map(categories.map((item) => [item.id, item]));
  const chain: CategoryRow[] = [];
  const visited = new Set<string>();
  let current: CategoryRow | undefined = category;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }

  return [
    { href: "/", label: "Home" },
    ...chain.map((item, index) => ({
      href: index === chain.length - 1 ? undefined : item.url_path,
      label: item.label,
    })),
  ];
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-2 text-sm text-neutral-600">
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-2">
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {item.href ? (
              <Link className="underline-offset-4 hover:underline" href={item.href}>
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-neutral-900">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
