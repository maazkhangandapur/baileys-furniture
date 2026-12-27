import Link from "next/link";

import type { CategoryRow } from "@/types/database";

export type BreadcrumbItem = Readonly<{
  href?: string;
  label: string;
}>;

type BreadcrumbsProps = Readonly<{
  items: readonly BreadcrumbItem[];
  variant?: "light" | "dark";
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

export function Breadcrumbs({ items, variant = "light" }: BreadcrumbsProps) {
  const isDark = variant === "dark";

  return (
    <nav aria-label="Breadcrumb">
      <ol
        className={`flex flex-wrap items-center gap-2 text-xs font-medium ${
          isDark ? "text-[#DCD6CA]" : "text-[#5C5751]"
        }`}
      >
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-2">
            {index > 0 ? (
              <span
                aria-hidden="true"
                className={isDark ? "text-[#C8A45D]/55" : "text-[#C8C0B2]"}
              >
                /
              </span>
            ) : null}
            {item.href ? (
              <Link
                className={`transition-colors ${
                  isDark ? "hover:text-[#D4AF63]" : "hover:text-[#9A7B3E]"
                }`}
                href={item.href}
              >
                {item.label}
              </Link>
            ) : (
              <span
                aria-current="page"
                className={`font-semibold ${
                  isDark ? "text-white" : "text-[#141F1A]"
                }`}
              >
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
