"use client";

import type { MouseEvent } from "react";

import { useWishlist } from "@/components/wishlist/wishlist-provider";
import type { WishlistItem } from "@/lib/wishlist/model";

type WishlistToggleButtonProps = Readonly<{
  item: WishlistItem;
  variant?: "card-overlay" | "icon-action" | "button";
  className?: string;
}>;

export function WishlistToggleButton({
  item,
  variant = "card-overlay",
  className = "",
}: WishlistToggleButtonProps) {
  const { isSaved, toggleItem, hydrated } = useWishlist();
  const saved = hydrated && isSaved(item.slug);

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    toggleItem(item);
  };

  const label = saved
    ? `Remove ${item.name} from wishlist`
    : `Save ${item.name} to wishlist`;

  if (variant === "button") {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        aria-label={label}
        title={label}
        className={`inline-flex items-center justify-center gap-2 rounded-full border px-5 py-3 text-sm font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35] ${
          saved
            ? "border-[#8C5E35] bg-[#FAF7F2] text-[#8C5E35] hover:bg-[#F2ECE1]"
            : "border-[#DCD5C8] bg-white text-[#1A1816] hover:border-[#8C5E35] hover:text-[#8C5E35]"
        } ${className}`}
      >
        <svg
          className={`h-4 w-4 transition-transform duration-200 ${
            saved ? "fill-[#8C5E35] text-[#8C5E35] scale-110" : "fill-none text-current"
          }`}
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={saved ? 0 : 2}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
          />
        </svg>
        <span>{saved ? "Saved to Wishlist" : "Save to Wishlist"}</span>
      </button>
    );
  }

  if (variant === "icon-action") {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        aria-label={label}
        title={label}
        className={`flex size-13 sm:size-14 shrink-0 items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35] ${
          saved
            ? "border-[#8C5E35] bg-[#8C5E35] text-white shadow-md hover:bg-[#724B2A]"
            : "border-[#DCD5C8] bg-white text-[#1A1816] shadow-xs hover:border-[#8C5E35] hover:text-[#8C5E35]"
        } ${className}`}
      >
        <svg
          className={`h-6 w-6 transition-transform duration-200 ${
            saved ? "scale-105" : "hover:scale-105"
          }`}
          fill={saved ? "currentColor" : "none"}
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={saved ? 0 : 1.75}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
          />
        </svg>
      </button>
    );
  }

  // Default: "card-overlay" for product listing cards
  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={`group/wishlist flex size-8 sm:size-9 items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5E35] ${
        saved
          ? "border-[#8C5E35] bg-[#FAF7F2] text-[#8C5E35] shadow-sm hover:scale-110"
          : "border-[#EAE3D6] bg-white/90 text-[#2C2926]/70 backdrop-blur-xs shadow-xs hover:border-[#8C5E35] hover:bg-white hover:text-[#8C5E35] hover:scale-110"
      } ${className}`}
    >
      <svg
        className={`h-4 w-4 sm:h-4.5 sm:w-4.5 transition-transform duration-150 ${
          saved ? "fill-[#8C5E35] text-[#8C5E35] scale-105" : "fill-none text-current"
        }`}
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={saved ? 0 : 2}
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
        />
      </svg>
    </button>
  );
}
