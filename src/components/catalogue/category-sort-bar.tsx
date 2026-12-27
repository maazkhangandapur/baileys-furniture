"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import type { CategorySortOption } from "@/lib/catalogue/sorting";

type CategorySortBarProps = Readonly<{
  currentSort: CategorySortOption;
  totalCount: number;
  startIndex?: number;
  endIndex?: number;
}>;

export function CategorySortBar({
  currentSort,
  totalCount,
  startIndex,
  endIndex,
}: CategorySortBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const handleSortChange = (newSort: string) => {
    const params = new URLSearchParams(searchParams?.toString() || "");
    if (newSort === "featured") {
      params.delete("sort");
    } else {
      params.set("sort", newSort);
    }
    // Changing sort automatically drops page (resets to Page 1)
    params.delete("page");

    const queryString = params.toString();
    const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;

    startTransition(() => {
      router.replace(targetUrl, { scroll: false });
    });
  };

  return (
    <div className="flex flex-col gap-3.5 rounded-2xl border border-[#D5CEC2] bg-white px-4 py-3.5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="flex items-center gap-1.5 text-xs font-medium text-[#3D3832] sm:text-sm">
        <span>Showing</span>
        {startIndex !== undefined && endIndex !== undefined && totalCount > 0 ? (
          <>
            <span className="font-serif font-bold text-[#141F1A]">
              {startIndex}–{endIndex}
            </span>
            <span>of</span>
            <span className="font-serif font-bold text-[#141F1A]">
              {totalCount}
            </span>
            <span>
              {totalCount === 1 ? "handcrafted piece" : "handcrafted pieces"}
            </span>
          </>
        ) : (
          <>
            <span className="font-serif font-bold text-[#141F1A]">{totalCount}</span>
            <span>
              {totalCount === 1 ? "handcrafted piece" : "handcrafted pieces"}
            </span>
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <label
          htmlFor="category-sort-select"
          className="text-xs font-semibold uppercase tracking-wider text-[#5C5751]"
        >
          Sort by:
        </label>
        <div className="relative">
          <select
            id="category-sort-select"
            value={currentSort}
            disabled={isPending}
            onChange={(e) => handleSortChange(e.target.value)}
            aria-label="Sort products"
            className="cursor-pointer appearance-none rounded-xl border border-[#D5CEC2] bg-[#FAF7F2] py-2 pl-3.5 pr-8 text-xs font-semibold text-[#141F1A] shadow-2xs outline-none transition hover:border-[#192721] focus:border-[#192721] focus:ring-1 focus:ring-[#192721] disabled:opacity-60 sm:text-sm"
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="name-asc">Name: A to Z</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-[#9A7B3E]">
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
