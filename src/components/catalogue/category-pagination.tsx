import Link from "next/link";

import {
  type CategoryFilterState,
  buildCategoryFilterUrl,
} from "@/lib/catalogue/filtering";

interface CategoryPaginationProps {
  readonly pathname: string;
  readonly currentPage: number;
  readonly totalPages: number;
  readonly totalItems: number;
  readonly startIndex: number;
  readonly endIndex: number;
  readonly activeFilters: CategoryFilterState;
  readonly currentSort?: string;
}

/**
 * Generates an array of page numbers with smart ellipsis.
 * e.g. [1, 2, 3, 4, 5, "...", 12] or [1, "...", 4, 5, 6, "...", 12]
 */
function getPageNumbers(
  currentPage: number,
  totalPages: number,
): (number | "...")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "...", totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [
      1,
      "...",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  return [
    1,
    "...",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "...",
    totalPages,
  ];
}

export function CategoryPagination({
  pathname,
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  activeFilters,
  currentSort,
}: CategoryPaginationProps) {
  if (totalPages <= 1) return null;

  const pageNumbers = getPageNumbers(currentPage, totalPages);

  const createPageUrl = (page: number) => {
    return buildCategoryFilterUrl(pathname, activeFilters, currentSort, {
      page: page > 1 ? page : null,
    });
  };

  return (
    <nav
      aria-label="Catalogue pagination"
      className="mt-10 sm:mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#EAE3D6] pt-6"
    >
      <p className="text-xs sm:text-sm text-[#706B65] font-medium order-2 sm:order-1">
        Showing{" "}
        <span className="font-semibold text-[#1A1816]">
          {startIndex}–{endIndex}
        </span>{" "}
        of <span className="font-semibold text-[#1A1816]">{totalItems}</span>{" "}
        products
      </p>

      <ul className="flex items-center gap-1.5 order-1 sm:order-2">
        {/* Previous Page Button */}
        <li>
          {currentPage > 1 ? (
            <Link
              href={createPageUrl(currentPage - 1)}
              scroll={true}
              aria-label="Go to previous page"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCD5C8] bg-white px-3 text-xs font-semibold text-[#1A1816] shadow-2xs hover:border-[#8C5E35] hover:text-[#8C5E35] transition-colors"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              <span>Previous</span>
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAE3D6] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#A0988E] cursor-not-allowed select-none"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              <span>Previous</span>
            </span>
          )}
        </li>

        {/* Page Number Buttons */}
        {pageNumbers.map((item, idx) => {
          if (item === "...") {
            return (
              <li key={`ellipsis-${idx}`}>
                <span className="flex h-9 w-8 items-center justify-center text-xs text-[#706B65] select-none">
                  …
                </span>
              </li>
            );
          }

          const isCurrent = item === currentPage;
          return (
            <li key={item}>
              {isCurrent ? (
                <span
                  aria-current="page"
                  className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl bg-[#1A1816] px-3 text-xs font-bold text-white shadow-2xs select-none"
                >
                  {item}
                </span>
              ) : (
                <Link
                  href={createPageUrl(item)}
                  scroll={true}
                  aria-label={`Go to page ${item}`}
                  className="inline-flex h-9 min-w-9 items-center justify-center rounded-xl border border-[#DCD5C8] bg-white px-3 text-xs font-semibold text-[#1A1816] shadow-2xs hover:border-[#8C5E35] hover:text-[#8C5E35] transition-colors"
                >
                  {item}
                </Link>
              )}
            </li>
          );
        })}

        {/* Next Page Button */}
        <li>
          {currentPage < totalPages ? (
            <Link
              href={createPageUrl(currentPage + 1)}
              scroll={true}
              aria-label="Go to next page"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#DCD5C8] bg-white px-3 text-xs font-semibold text-[#1A1816] shadow-2xs hover:border-[#8C5E35] hover:text-[#8C5E35] transition-colors"
            >
              <span>Next</span>
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAE3D6] bg-[#FAF7F2] px-3 text-xs font-semibold text-[#A0988E] cursor-not-allowed select-none"
            >
              <span>Next</span>
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
