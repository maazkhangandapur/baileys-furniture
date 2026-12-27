"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import {
  type CategoryFacets,
  type CategoryFilterState,
  type CategoryFilterUpdates,
  buildCategoryFilterUrl,
  formatChairLabel,
  formatColourLabel,
  formatMaterialLabel,
  formatSizeLabel,
  getColourSwatchBackground,
} from "@/lib/catalogue/filtering";

interface CategoryFilterSidebarProps {
  readonly facets: CategoryFacets;
  readonly activeFilters: CategoryFilterState;
  readonly totalMatches: number;
}

export function CategoryFilterSidebar({
  facets,
  activeFilters,
  totalMatches,
}: CategoryFilterSidebarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Compute clean price bounds in increments of £10 (or £5 for narrow ranges)
  const rawMinPounds = Math.floor((facets.priceBounds?.minPence ?? 0) / 100);
  const rawMaxPounds = Math.ceil((facets.priceBounds?.maxPence ?? 200000) / 100);
  const boundsMin = Math.max(0, Math.floor(rawMinPounds / 10) * 10);
  const boundsMax = Math.max(boundsMin + 50, Math.ceil(rawMaxPounds / 10) * 10);
  const step = boundsMax - boundsMin <= 100 ? 5 : 10;

  // Local dual slider state with render-time sync on external prop changes
  const [prevMinPrice, setPrevMinPrice] = useState(activeFilters.minPrice);
  const [prevMaxPrice, setPrevMaxPrice] = useState(activeFilters.maxPrice);
  const [localMin, setLocalMin] = useState(
    activeFilters.minPrice !== undefined ? activeFilters.minPrice : boundsMin,
  );
  const [localMax, setLocalMax] = useState(
    activeFilters.maxPrice !== undefined ? activeFilters.maxPrice : boundsMax,
  );
  const [activeThumb, setActiveThumb] = useState<"min" | "max">("min");
  const commitTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Desktop sidebar ref and dynamic top calculation for sticky-to-bottom behavior
  const desktopSidebarRef = useRef<HTMLElement | null>(null);
  const [stickyTop, setStickyTop] = useState<number>(96);

  // Sync state during render when props change (official React 19 pattern)
  if (
    activeFilters.minPrice !== prevMinPrice ||
    activeFilters.maxPrice !== prevMaxPrice
  ) {
    setPrevMinPrice(activeFilters.minPrice);
    setPrevMaxPrice(activeFilters.maxPrice);
    setLocalMin(
      activeFilters.minPrice !== undefined ? activeFilters.minPrice : boundsMin,
    );
    setLocalMax(
      activeFilters.maxPrice !== undefined ? activeFilters.maxPrice : boundsMax,
    );
  }

  // Dynamic sticky top calculation for natural sticky-to-bottom behavior
  useEffect(() => {
    const el = desktopSidebarRef.current;
    if (!el) return;

    const updateStickyTop = () => {
      if (typeof window === "undefined" || window.innerWidth < 1024) return;
      const TOP_OFFSET = 96; // header clearance when sidebar is shorter than viewport
      const BOTTOM_GAP = 24;
      const viewportHeight = window.innerHeight;
      const sidebarHeight = el.getBoundingClientRect().height;
      const nextTop =
        sidebarHeight + TOP_OFFSET + BOTTOM_GAP > viewportHeight
          ? viewportHeight - sidebarHeight - BOTTOM_GAP // negative value -> scrolls with page until base hits viewport bottom, then sticks
          : TOP_OFFSET;
      setStickyTop(Math.round(nextTop));
    };

    updateStickyTop();
    const rafId = requestAnimationFrame(updateStickyTop);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        updateStickyTop();
      });
      resizeObserver.observe(el);
    }

    window.addEventListener("resize", updateStickyTop);

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", updateStickyTop);
    };
  }, [facets, activeFilters]);

  // Cleanup pending commit timer on unmount
  useEffect(() => {
    return () => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
      }
    };
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      const originalStyle = window.getComputedStyle(document.body).overflow;
      document.body.style.overflow = "hidden";
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") setIsMobileOpen(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        document.body.style.overflow = originalStyle;
        window.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [isMobileOpen]);

  const currentSort = searchParams.get("sort") || undefined;

  const navigateFilters = useCallback(
    (updates: CategoryFilterUpdates) => {
      const url = buildCategoryFilterUrl(
        pathname,
        activeFilters,
        currentSort,
        updates,
      );
      startTransition(() => {
        router.replace(url, { scroll: false });
      });
    },
    [pathname, activeFilters, currentSort, router],
  );

  const commitPriceChange = useCallback(
    (min: number, max: number) => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      navigateFilters({
        minPrice: min > boundsMin ? min : null,
        maxPrice: max < boundsMax ? max : null,
      });
    },
    [navigateFilters, boundsMin, boundsMax],
  );

  const scheduleCommit = useCallback(
    (min: number, max: number) => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
      }
      commitTimerRef.current = setTimeout(() => {
        navigateFilters({
          minPrice: min > boundsMin ? min : null,
          maxPrice: max < boundsMax ? max : null,
        });
      }, 250);
    },
    [navigateFilters, boundsMin, boundsMax],
  );

  const handleMinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Math.min(Number(e.target.value), localMax - step);
    setLocalMin(value);
    setActiveThumb("min");
    scheduleCommit(value, localMax);
  };

  const handleMaxChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = Math.max(Number(e.target.value), localMin + step);
    setLocalMax(value);
    setActiveThumb("max");
    scheduleCommit(localMin, value);
  };

  const handleSliderRelease = () => {
    commitPriceChange(localMin, localMax);
  };

  const handleClearAll = () => {
    setLocalMin(boundsMin);
    setLocalMax(boundsMax);
    const url = buildCategoryFilterUrl(pathname, {}, currentSort, {
      sub: null,
      size: null,
      chairs: null,
      colour: null,
      material: null,
      minPrice: null,
      maxPrice: null,
      inStock: null,
      cod: null,
    });
    startTransition(() => {
      router.replace(url, { scroll: false });
    });
  };

  const activeCount = countActiveFilters(activeFilters);

  // Calculate track fill percentages for dual range slider
  const minPercent = Math.min(
    100,
    Math.max(0, ((localMin - boundsMin) / (boundsMax - boundsMin)) * 100),
  );
  const maxPercent = Math.min(
    100,
    Math.max(0, ((localMax - boundsMin) / (boundsMax - boundsMin)) * 100),
  );

  const filterContent = (
    <div className="space-y-6 text-sm">
      {/* 1. Price Range Dual-Thumb Slider (Always Top Section) */}
      <div className="border-b border-[#D5CEC2] pb-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#141F1A]">
            Price Range
          </h3>
          {(activeFilters.minPrice !== undefined ||
            activeFilters.maxPrice !== undefined) && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setLocalMin(boundsMin);
                setLocalMax(boundsMax);
                commitPriceChange(boundsMin, boundsMax);
              }}
              className="text-[11px] font-semibold text-[#9A7B3E] hover:text-[#192721] hover:underline"
            >
              Reset
            </button>
          )}
        </div>

        {/* Live formatted price indicator badges */}
        <div className="mt-3 flex items-center justify-between text-xs font-semibold text-[#141F1A]">
          <span className="rounded-md border border-[#D5CEC2] bg-[#FAF7F2] px-2 py-1 shadow-2xs">
            £{localMin}
          </span>
          <span className="text-xs font-normal text-[#5C5751]">to</span>
          <span className="rounded-md border border-[#D5CEC2] bg-[#FAF7F2] px-2 py-1 shadow-2xs">
            £{localMax}
          </span>
        </div>

        {/* Dual Slider Control */}
        <div className="relative mt-4 flex h-6 items-center">
          {/* Inactive Track */}
          <div className="absolute left-0 right-0 h-1.5 rounded-full bg-[#D5CEC2]" />

          {/* Active Highlight Track */}
          <div
            className="absolute h-1.5 rounded-full bg-[#192721]"
            style={{
              left: `${minPercent}%`,
              width: `${Math.max(0, maxPercent - minPercent)}%`,
            }}
          />

          {/* Range Input: Min */}
          <input
            type="range"
            min={boundsMin}
            max={boundsMax}
            step={step}
            value={localMin}
            aria-label="Minimum price"
            aria-valuemin={boundsMin}
            aria-valuemax={boundsMax}
            aria-valuenow={localMin}
            onPointerDown={() => setActiveThumb("min")}
            onFocus={() => setActiveThumb("min")}
            onChange={handleMinChange}
            onPointerUp={handleSliderRelease}
            onTouchEnd={handleSliderRelease}
            onKeyUp={handleSliderRelease}
            className={`pointer-events-none absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:appearance-none [&::-moz-range-track]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#192721] [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110 [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#192721] [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:active:cursor-grabbing ${
              activeThumb === "min" ? "z-20" : "z-10"
            }`}
          />

          {/* Range Input: Max */}
          <input
            type="range"
            min={boundsMin}
            max={boundsMax}
            step={step}
            value={localMax}
            aria-label="Maximum price"
            aria-valuemin={boundsMin}
            aria-valuemax={boundsMax}
            aria-valuenow={localMax}
            onPointerDown={() => setActiveThumb("max")}
            onFocus={() => setActiveThumb("max")}
            onChange={handleMaxChange}
            onPointerUp={handleSliderRelease}
            onTouchEnd={handleSliderRelease}
            onKeyUp={handleSliderRelease}
            className={`pointer-events-none absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent [&::-webkit-slider-runnable-track]:appearance-none [&::-moz-range-track]:appearance-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#192721] [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:active:cursor-grabbing [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110 [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#192721] [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:active:cursor-grabbing ${
              activeThumb === "max" ? "z-20" : "z-10"
            }`}
          />
        </div>

        <div className="mt-1 flex items-center justify-between text-[11px] text-[#5C5751]">
          <span>£{boundsMin}</span>
          <span>£{boundsMax}</span>
        </div>
      </div>

      {/* 2. Subcategories / Collections */}
      {facets.subcategories.length > 0 && (
        <div className="border-b border-[#D5CEC2] pb-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#141F1A]">
            Collections
          </h3>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {facets.subcategories.map((sub) => {
              const isSelected =
                activeFilters.sub?.toLowerCase() === sub.value.toLowerCase();
              return (
                <button
                  key={sub.value}
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    navigateFilters({ sub: isSelected ? undefined : sub.value })
                  }
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium whitespace-normal break-words transition-all ${
                    isSelected
                      ? "bg-[#192721] text-[#FAF7F2] shadow-xs"
                      : "border border-[#D5CEC2] bg-[#FAF7F2] text-[#3D3832] hover:border-[#192721]"
                  }`}
                >
                  <span className="break-words">{sub.label}</span>
                  <span
                    className={`shrink-0 text-[10px] ${
                      isSelected ? "text-[#D4AF63]" : "text-[#5C5751]"
                    }`}
                  >
                    ({sub.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Size (Beds & Mattresses) */}
      {facets.sizes.length > 0 && (
        <div className="border-b border-[#D5CEC2] pb-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#141F1A]">
            Size
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {facets.sizes.map((s) => {
              const isSelected = activeFilters.size === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    navigateFilters({ size: isSelected ? undefined : s.value })
                  }
                  className={`flex items-center justify-between gap-1.5 rounded-lg px-3 py-2 text-left text-xs font-semibold whitespace-normal break-words transition-all ${
                    isSelected
                      ? "bg-[#192721] text-[#FAF7F2] shadow-xs"
                      : "border border-[#D5CEC2] bg-[#FAF7F2] text-[#3D3832] hover:border-[#192721]"
                  }`}
                >
                  <span className="break-words">{s.label}</span>
                  <span
                    className={`shrink-0 text-[10px] ${
                      isSelected ? "text-[#D4AF63]" : "text-[#5C5751]"
                    }`}
                  >
                    {s.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Chair Count (Dining Tables) */}
      {facets.chairs.length > 0 && (
        <div className="border-b border-[#D5CEC2] pb-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#141F1A]">
            Seating Capacity
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {facets.chairs.map((c) => {
              const isSelected = activeFilters.chairs === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    navigateFilters({ chairs: isSelected ? undefined : c.value })
                  }
                  className={`inline-flex max-w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold whitespace-normal break-words transition-all ${
                    isSelected
                      ? "bg-[#192721] text-[#FAF7F2] shadow-xs"
                      : "border border-[#D5CEC2] bg-[#FAF7F2] text-[#3D3832] hover:border-[#192721]"
                  }`}
                >
                  <span className="break-words">{c.label}</span>
                  <span
                    className={`shrink-0 text-[10px] ${
                      isSelected ? "text-[#D4AF63]" : "text-[#5C5751]"
                    }`}
                  >
                    ({c.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Colours */}
      {facets.colours.length > 0 && (
        <div className="border-b border-[#D5CEC2] pb-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#141F1A]">
            Colour
          </h3>
          <div className="mt-3 grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {facets.colours.map((col) => {
              const isSelected = activeFilters.colour === col.value;
              const swatchBg = getColourSwatchBackground(col.value);
              return (
                <button
                  key={col.value}
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    navigateFilters({ colour: isSelected ? undefined : col.value })
                  }
                  title={`${col.label} (${col.count})`}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-all ${
                    isSelected
                      ? "bg-[#192721] font-semibold text-[#FAF7F2] shadow-xs"
                      : "border border-[#D5CEC2] bg-[#FAF7F2] text-[#3D3832] hover:border-[#192721]"
                  }`}
                >
                  <span
                    className={`h-4 w-4 shrink-0 rounded-full border border-black/15 shadow-2xs ${
                      isSelected ? "ring-2 ring-[#C8A45D] ring-offset-1" : ""
                    }`}
                    style={{ background: swatchBg }}
                  />
                  <span className="flex-1 truncate">{col.label}</span>
                  <span
                    className={`shrink-0 text-[10px] ${
                      isSelected ? "text-[#D4AF63]" : "text-[#5C5751]"
                    }`}
                  >
                    {col.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Material / Fabric */}
      {facets.materials.length > 0 && (
        <div className="border-b border-[#D5CEC2] pb-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#141F1A]">
            Material &amp; Fabric
          </h3>
          <div className="mt-3 space-y-1.5">
            {facets.materials.map((mat) => {
              const isSelected = activeFilters.material === mat.value;
              return (
                <button
                  key={mat.value}
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    navigateFilters({
                      material: isSelected ? undefined : mat.value,
                    })
                  }
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs whitespace-normal break-words transition-all ${
                    isSelected
                      ? "bg-[#192721] font-semibold text-[#FAF7F2] shadow-xs"
                      : "border border-[#D5CEC2] bg-[#FAF7F2] text-[#3D3832] hover:border-[#192721]"
                  }`}
                >
                  <span className="break-words">{mat.label}</span>
                  <span
                    className={`shrink-0 text-[10px] ${
                      isSelected ? "text-[#D4AF63]" : "text-[#5C5751]"
                    }`}
                  >
                    ({mat.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. Availability & Cash On Delivery */}
      <div className="space-y-2.5">
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#D5CEC2] bg-[#FAF7F2] px-3 py-2 text-xs transition-colors hover:border-[#192721]">
          <span className="font-medium text-[#141F1A]">In Stock Only</span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[#5C5751]">
              ({facets.inStockCount})
            </span>
            <input
              type="checkbox"
              checked={Boolean(activeFilters.inStock)}
              onChange={(e) =>
                navigateFilters({ inStock: e.target.checked ? true : undefined })
              }
              className="h-4 w-4 rounded-sm border-[#D5CEC2] text-[#192721] accent-[#192721] focus:ring-[#192721]"
            />
          </div>
        </label>

        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#D5CEC2] bg-[#FAF7F2] px-3 py-2 text-xs transition-colors hover:border-[#192721]">
          <span className="font-medium text-[#141F1A]">Cash on Delivery</span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[#5C5751]">
              ({facets.codCount})
            </span>
            <input
              type="checkbox"
              checked={Boolean(activeFilters.cod)}
              onChange={(e) =>
                navigateFilters({ cod: e.target.checked ? true : undefined })
              }
              className="h-4 w-4 rounded-sm border-[#D5CEC2] text-[#192721] accent-[#192721] focus:ring-[#192721]"
            />
          </div>
        </label>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Drawer Trigger Button (Visible only on < lg) */}
      <div className="mb-4 lg:hidden">
        <button
          type="button"
          onClick={() => setIsMobileOpen(true)}
          className="flex w-full items-center justify-between rounded-xl border border-[#D5CEC2] bg-white px-4 py-3 text-xs font-semibold text-[#141F1A] shadow-2xs transition-colors hover:border-[#192721]"
        >
          <div className="flex items-center gap-2">
            <svg
              className="h-4 w-4 text-[#9A7B3E]"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
              />
            </svg>
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#192721] text-[10px] font-bold text-[#FAF7F2]">
                {activeCount}
              </span>
            )}
          </div>
          <span className="text-xs text-[#5C5751]">
            {totalMatches} {totalMatches === 1 ? "Product" : "Products"}
          </span>
        </button>
      </div>

      {/* Mobile Drawer Backdrop & Modal */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-[#141F1A]/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <div className="fixed inset-y-0 left-0 z-10 flex w-full max-w-xs flex-col bg-white shadow-2xl animate-in slide-in-from-left duration-200">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#D5CEC2] px-5 py-4">
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-lg font-bold text-[#141F1A]">
                  Filters
                </h2>
                {activeCount > 0 && (
                  <span className="rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-2 py-0.5 text-xs font-semibold text-[#141F1A]">
                    {activeCount} active
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="rounded-lg p-1.5 text-[#5C5751] hover:bg-[#EFEAE0] hover:text-[#141F1A]"
                aria-label="Close filters drawer"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {/* Scrollable Facet Content */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {filterContent}
            </div>

            {/* Footer */}
            <div className="flex gap-2.5 border-t border-[#D5CEC2] bg-[#FAF7F2] p-4">
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="flex-1 rounded-xl border border-[#D5CEC2] bg-white py-2.5 text-xs font-semibold text-[#141F1A] shadow-2xs hover:border-[#192721]"
                >
                  Reset All
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="flex-2 rounded-xl bg-[#192721] py-2.5 text-xs font-semibold text-[#FAF7F2] shadow-2xs transition-colors hover:bg-[#243830]"
              >
                View {totalMatches} {totalMatches === 1 ? "Product" : "Products"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Sticky Sidebar */}
      <aside
        ref={desktopSidebarRef}
        aria-label="Product filters"
        style={{ top: `${stickyTop}px` }}
        className="hidden w-64 shrink-0 rounded-2xl border border-[#D5CEC2] bg-white p-5 shadow-sm lg:block lg:sticky lg:self-start"
      >
        <div className="mb-4 flex items-center justify-between border-b border-[#D5CEC2] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-base font-bold text-[#141F1A]">
              Filters
            </h2>
            {activeCount > 0 && (
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#192721] text-[10px] font-bold text-[#FAF7F2]">
                {activeCount}
              </span>
            )}
          </div>
          {activeCount > 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleClearAll}
              className="text-xs font-semibold text-[#9A7B3E] hover:text-[#192721] hover:underline"
            >
              Reset all
            </button>
          )}
        </div>

        {filterContent}
      </aside>
    </>
  );
}

interface ActiveFilterChipsProps {
  readonly activeFilters: CategoryFilterState;
  readonly facets: CategoryFacets;
}

export function ActiveFilterChips({
  activeFilters,
  facets,
}: ActiveFilterChipsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  const currentSort = searchParams.get("sort") || undefined;
  const activeCount = countActiveFilters(activeFilters);

  if (activeCount === 0) return null;

  const removeFilter = (key: keyof CategoryFilterState) => {
    const url = buildCategoryFilterUrl(pathname, activeFilters, currentSort, {
      [key]: null,
    });
    startTransition(() => {
      router.replace(url, { scroll: false });
    });
  };

  const clearAll = () => {
    const url = buildCategoryFilterUrl(pathname, {}, currentSort, {
      sub: null,
      size: null,
      chairs: null,
      colour: null,
      material: null,
      minPrice: null,
      maxPrice: null,
      inStock: null,
      cod: null,
    });
    startTransition(() => {
      router.replace(url, { scroll: false });
    });
  };

  const getSubLabel = (val: string) => {
    const found = facets.subcategories.find(
      (s) => s.value.toLowerCase() === val.toLowerCase(),
    );
    return found ? found.label : val;
  };

  return (
    <div className="flex flex-wrap items-center gap-2 pt-3 pb-1">
      <span className="text-xs font-semibold text-[#5C5751]">Active filters:</span>

      {activeFilters.sub && (
        <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-left text-xs font-medium text-[#141F1A] shadow-2xs whitespace-normal break-words">
          <span className="break-words">Collection: {getSubLabel(activeFilters.sub)}</span>
          <button
            type="button"
            onClick={() => removeFilter("sub")}
            className="shrink-0 text-[#5C5751] hover:text-[#141F1A]"
            aria-label={`Remove ${activeFilters.sub} collection filter`}
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.size && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>Size: {formatSizeLabel(activeFilters.size)}</span>
          <button
            type="button"
            onClick={() => removeFilter("size")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label={`Remove ${activeFilters.size} size filter`}
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.chairs && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>{formatChairLabel(activeFilters.chairs)}</span>
          <button
            type="button"
            onClick={() => removeFilter("chairs")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label={`Remove ${activeFilters.chairs} chairs filter`}
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.colour && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span
            className="h-2.5 w-2.5 rounded-full border border-black/20"
            style={{
              background: getColourSwatchBackground(activeFilters.colour),
            }}
          />
          <span>Colour: {formatColourLabel(activeFilters.colour)}</span>
          <button
            type="button"
            onClick={() => removeFilter("colour")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label={`Remove ${activeFilters.colour} colour filter`}
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.material && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>Material: {formatMaterialLabel(activeFilters.material)}</span>
          <button
            type="button"
            onClick={() => removeFilter("material")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label={`Remove ${activeFilters.material} material filter`}
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.minPrice !== undefined && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>Min: £{activeFilters.minPrice}</span>
          <button
            type="button"
            onClick={() => removeFilter("minPrice")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label="Remove minimum price filter"
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.maxPrice !== undefined && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>Max: £{activeFilters.maxPrice}</span>
          <button
            type="button"
            onClick={() => removeFilter("maxPrice")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label="Remove maximum price filter"
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.inStock && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>In Stock Only</span>
          <button
            type="button"
            onClick={() => removeFilter("inStock")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label="Remove in stock filter"
          >
            ✕
          </button>
        </span>
      )}

      {activeFilters.cod && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D5CEC2] bg-[#EFEAE0] px-3 py-1 text-xs font-medium text-[#141F1A] shadow-2xs">
          <span>Cash on Delivery</span>
          <button
            type="button"
            onClick={() => removeFilter("cod")}
            className="text-[#5C5751] hover:text-[#141F1A]"
            aria-label="Remove cash on delivery filter"
          >
            ✕
          </button>
        </span>
      )}

      <button
        type="button"
        onClick={clearAll}
        className="text-xs font-semibold text-[#192721] underline hover:text-[#9A7B3E]"
      >
        Clear all
      </button>
    </div>
  );
}

function countActiveFilters(filters: CategoryFilterState): number {
  let count = 0;
  if (filters.sub) count++;
  if (filters.size) count++;
  if (filters.chairs) count++;
  if (filters.colour) count++;
  if (filters.material) count++;
  if (filters.minPrice !== undefined) count++;
  if (filters.maxPrice !== undefined) count++;
  if (filters.inStock) count++;
  if (filters.cod) count++;
  return count;
}
