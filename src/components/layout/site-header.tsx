"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { useBasket } from "@/components/basket/basket-provider";
import { useWishlist } from "@/components/wishlist/wishlist-provider";
import { createClient } from "@/lib/supabase/client";

import { navigationCategories } from "@/lib/catalogue/navigation";

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
});

function formatPrice(pence: number): string {
  return gbp.format(pence / 100);
}

export function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();

  const { hydrated, itemCount } = useBasket();
  const {
    hydrated: wishlistHydrated,
    itemCount: rawWishlistCount,
    items: wishlistItems,
    removeItem: removeWishlistItem,
    clear: clearWishlist,
  } = useWishlist();
  const wishlistCount = wishlistHydrated ? rawWishlistCount : 0;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [customer, setCustomer] = useState<{
    readonly id: string;
    readonly email?: string;
    readonly firstName: string;
  } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const supabase = createClient();

    const resolveCustomer = (
      user: {
        id: string;
        email?: string;
        user_metadata?: Record<string, unknown>;
      } | null,
    ) => {
      if (!user) return null;
      const metaFirst =
        typeof user.user_metadata?.first_name === "string"
          ? user.user_metadata.first_name.trim()
          : "";
      const emailPrefix = user.email ? user.email.split("@")[0] : "";
      return {
        id: user.id,
        email: user.email,
        firstName: metaFirst || emailPrefix || "Customer",
      };
    };

    supabase.auth
      .getUser()
      .then(({ data: { user } }) => {
        setCustomer(resolveCustomer(user));
      })
      .catch(() => {
        setCustomer(null);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setCustomer(resolveCustomer(session?.user ?? null));
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    try {
      setSigningOut(true);
      const supabase = createClient();
      await supabase.auth.signOut();
      setCustomer(null);
      setAccountOpen(false);
      setMobileMenuOpen(false);
      // Full page load guarantees session cookies and RSC cache invalidation
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } catch {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    } finally {
      setSigningOut(false);
    }
  };

  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [openMobileAccordions, setOpenMobileAccordions] = useState<
    Record<string, boolean>
  >({});

  const headerRef = useRef<HTMLElement>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Close flyouts on click-outside or Escape key
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
        setWishlistOpen(false);
        setAccountOpen(false);
        setActiveDropdown(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setWishlistOpen(false);
        setAccountOpen(false);
        setActiveDropdown(null);
        setMobileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleDocumentClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleDocumentClick);
      document.removeEventListener("keydown", handleKeyDown);
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, []);

  // Close popovers on route change
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchOpen(false);
    setWishlistOpen(false);
    setAccountOpen(false);
    setActiveDropdown(null);
  }, [pathname]);

  // Prevent background scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const isCategoryActive = (href: string) => {
    if (!pathname) return false;
    return pathname.startsWith(href);
  };

  const closeAllPopovers = () => {
    setSearchOpen(false);
    setWishlistOpen(false);
    setAccountOpen(false);
    setActiveDropdown(null);
  };

  const handleDropdownEnter = (name: string) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setActiveDropdown(name);
  };

  const handleDropdownLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setActiveDropdown(null);
    }, 150);
  };

  const toggleMobileAccordion = (name: string) => {
    setOpenMobileAccordions((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  // Hide storefront header and announcement bar on all admin routes
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <>
      {/* 1. Top Announcement Strip */}
      <div className="bg-[#192721] px-4 py-2 text-xs text-[#E8E4DC]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
            <span
              className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#A3B899] animate-pulse"
              aria-hidden="true"
            />
            <span className="font-medium text-[#E8E4DC]">
              UK Delivery from £10 · Cash on Delivery &amp; Card Accepted
            </span>
            <span
              className="hidden text-[#E8E4DC]/40 sm:inline"
              aria-hidden="true"
            >
              |
            </span>
            <span className="hidden text-[#E8E4DC]/80 sm:inline">
              1-Hour Same-Day ETA &amp; 30-Min Driver Call
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium text-[#E8E4DC]/85">
            <Link
              href="/track-order/"
              className="flex items-center gap-1.5 transition-colors hover:text-white"
            >
              <svg
                className="h-3.5 w-3.5 text-[#E8E4DC]/70"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
                />
              </svg>
              <span>Track Order</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Sticky Navigation Bar */}
      <header
        ref={headerRef}
        className="sticky top-0 z-40 w-full border-b border-[#EAE3D6] bg-[#FAF7F2]/95 backdrop-blur-md transition-all overflow-x-clip"
      >
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between flex-nowrap w-full whitespace-nowrap gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          {/* Brand Logo in 3D Embossed Tactile Finish */}
          <Link
            href="/"
            onClick={closeAllPopovers}
            className="group flex flex-col justify-center text-left transition-opacity hover:opacity-95 shrink-0"
            aria-label="Baileys Furniture Homepage"
          >
            <span
              className="font-serif text-lg sm:text-xl lg:text-[21px] xl:text-2xl font-bold tracking-tight select-none"
              style={{
                backgroundImage:
                  "linear-gradient(135deg, #1A1816 0%, #251D17 45%, #2C2219 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                filter:
                  "drop-shadow(0 1px 0 rgba(255,255,255,0.7)) drop-shadow(0 2px 4px rgba(26,24,22,0.28)) drop-shadow(0 4px 8px rgba(140,94,53,0.15))",
              }}
            >
              Baileys Furniture
            </span>
            <span
              className="-mt-0.5 hidden text-[9px] xl:text-[10px] font-semibold tracking-[0.2em] text-[#8C5E35] uppercase sm:block select-none"
              style={{
                textShadow: "0 1px 1px rgba(255,255,255,0.5)",
              }}
            >
              British Crafted Living
            </span>
          </Link>

          {/* Desktop Category Navigation with Luxury Dropdown Menus */}
          <nav
            aria-label="Main Navigation"
            className="hidden lg:flex items-center gap-2 xl:gap-3 2xl:gap-5 flex-nowrap shrink-0"
          >
            {navigationCategories.map((category) => {
              const active = isCategoryActive(category.href);
              const hasDropdown = Boolean(category.sections?.length);
              const isOpen = activeDropdown === category.name;

              return (
                <div
                  key={category.href}
                  className="relative"
                  onMouseEnter={() =>
                    hasDropdown && handleDropdownEnter(category.name)
                  }
                  onMouseLeave={() => hasDropdown && handleDropdownLeave()}
                >
                  <Link
                    href={category.href}
                    onClick={closeAllPopovers}
                    aria-expanded={hasDropdown ? isOpen : undefined}
                    aria-haspopup={hasDropdown ? "true" : undefined}
                    className={`group relative flex items-center gap-0.5 px-1.5 py-1 text-[13px] xl:text-[13.5px] 2xl:text-sm font-medium tracking-tight whitespace-nowrap transition-colors duration-200 ${
                      active || isOpen
                        ? "font-semibold text-[#8C5E35]"
                        : "text-[#2C2926] hover:text-[#8C5E35]"
                    }`}
                  >
                    <span>{category.name}</span>
                    {hasDropdown && (
                      <svg
                        className={`w-3 h-3 opacity-60 ml-0.5 transition-transform duration-200 ${
                          isOpen
                            ? "rotate-180 text-[#8C5E35] opacity-100"
                            : "text-[#2C2926] group-hover:text-[#8C5E35] group-hover:opacity-100"
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    )}
                    <span
                      className={`absolute bottom-0 left-1.5 right-1.5 h-0.5 bg-[#8C5E35] transition-all duration-200 ${
                        active || isOpen
                          ? "scale-x-100 opacity-100"
                          : "scale-x-0 opacity-0 group-hover:scale-x-100 group-hover:opacity-100"
                      }`}
                      aria-hidden="true"
                    />
                  </Link>

                  {/* Luxury Dropdown Mega-Menu */}
                  {hasDropdown && isOpen && (
                    <div
                      className={`absolute top-full z-50 pt-2 animate-in fade-in zoom-in-95 duration-150 ${
                        category.align === "right"
                          ? "right-0"
                          : category.align === "center"
                            ? "left-1/2 -translate-x-1/2"
                            : "left-0"
                      }`}
                    >
                      <div
                        className={`rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2] p-4 shadow-xl shadow-[#1A1816]/10 backdrop-blur-md whitespace-normal ${
                          (category.sections?.length ?? 0) > 1
                            ? "w-[440px] sm:w-[480px]"
                            : "w-64"
                        }`}
                      >
                        <div
                          className={
                            (category.sections?.length ?? 0) > 1
                              ? "grid grid-cols-2 gap-4"
                              : "space-y-1"
                          }
                        >
                          {category.sections?.map((sec, secIdx) => (
                            <div
                              key={sec.title ?? secIdx}
                              className="space-y-1"
                            >
                              {sec.title && (
                                <p className="mb-2 px-2.5 text-[11px] font-bold tracking-wider text-[#8C5E35] uppercase">
                                  {sec.title}
                                </p>
                              )}
                              <ul className="space-y-0.5">
                                {sec.links.map((link) => {
                                  const isLinkActive = pathname === link.href;
                                  return (
                                    <li key={link.href}>
                                      <Link
                                        href={link.href}
                                        onClick={closeAllPopovers}
                                        className={`block rounded-lg px-2.5 py-1.5 text-xs sm:text-sm transition-colors ${
                                          isLinkActive
                                            ? "bg-[#F2ECE1] font-semibold text-[#8C5E35]"
                                            : "font-medium text-[#2C2926] hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                                        }`}
                                      >
                                        {link.name}
                                      </Link>
                                    </li>
                                  );
                                })}
                              </ul>
                            </div>
                          ))}
                        </div>

                        {/* View All Footer Link */}
                        <div className="mt-3.5 border-t border-[#EAE3D6] pt-2.5 px-2">
                          <Link
                            href={category.href}
                            onClick={closeAllPopovers}
                            className="flex items-center justify-between text-xs font-semibold text-[#8C5E35] transition hover:text-[#724B2A]"
                          >
                            <span>
                              {category.viewAllText ??
                                `View All ${category.name}`}
                            </span>
                            <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Action Icons Suite */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
            {/* 1. 3D Search Icon */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setWishlistOpen(false);
                  setAccountOpen(false);
                  setActiveDropdown(null);
                }}
                aria-expanded={searchOpen}
                aria-label="Search catalogue"
                className={`group relative flex h-9 w-9 sm:h-10 sm:w-10 xl:h-10 xl:w-10 items-center justify-center rounded-xl border transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/40 ${
                  searchOpen
                    ? "border-[#8C5E35] bg-[#F2ECE1] shadow-[0_3px_10px_rgba(140,94,53,0.25)]"
                    : "border-[#EAE3D6]/90 bg-[#FAF7F2] shadow-[0_2px_5px_rgba(26,24,22,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-[#DCD5C8] hover:bg-[#F5EFE6] hover:shadow-[0_4px_12px_rgba(74,49,29,0.22),inset_0_1px_0_rgba(255,255,255,1)]"
                }`}
              >
                <svg
                  className="h-[18px] w-[18px] xl:h-5 xl:w-5 text-[#1A1816] transition-all duration-200 drop-shadow-[0_2px_4px_rgba(26,24,22,0.32)] group-hover:scale-105 group-hover:drop-shadow-[0_4px_8px_rgba(74,49,29,0.45)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient
                      id="darkOakSearch3D"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#D4A373" />
                      <stop offset="25%" stopColor="#9C6638" />
                      <stop offset="65%" stopColor="#4A311D" />
                      <stop offset="100%" stopColor="#1E1612" />
                    </linearGradient>
                    <radialGradient id="lensGlow3D" cx="35%" cy="35%" r="65%">
                      <stop offset="0%" stopColor="#FAF7F2" stopOpacity="0.65" />
                      <stop offset="60%" stopColor="#8C5E35" stopOpacity="0.18" />
                      <stop offset="100%" stopColor="#1E1612" stopOpacity="0.1" />
                    </radialGradient>
                  </defs>
                  <circle
                    cx="10.5"
                    cy="10.5"
                    r="6.5"
                    stroke="url(#darkOakSearch3D)"
                    strokeWidth="2.8"
                    fill="url(#lensGlow3D)"
                  />
                  <path
                    d="M7.5 7.5A4.5 4.5 0 0 1 13.5 7.5"
                    stroke="#FFF8EE"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeOpacity="0.9"
                  />
                  <line
                    x1="15.5"
                    y1="15.5"
                    x2="20.5"
                    y2="20.5"
                    stroke="url(#darkOakSearch3D)"
                    strokeWidth="3.4"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            {/* 2. 3D Wishlist Icon */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setWishlistOpen((prev) => !prev);
                  setSearchOpen(false);
                  setAccountOpen(false);
                  setActiveDropdown(null);
                }}
                aria-expanded={wishlistOpen}
                aria-label={`Wishlist (${wishlistCount} items)`}
                className={`group relative flex h-9 w-9 sm:h-10 sm:w-10 xl:h-10 xl:w-10 items-center justify-center rounded-xl border transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/40 ${
                  wishlistOpen
                    ? "border-[#8C5E35] bg-[#F2ECE1] shadow-[0_3px_10px_rgba(140,94,53,0.25)]"
                    : "border-[#EAE3D6]/90 bg-[#FAF7F2] shadow-[0_2px_5px_rgba(26,24,22,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-[#DCD5C8] hover:bg-[#F5EFE6] hover:shadow-[0_4px_12px_rgba(74,49,29,0.22),inset_0_1px_0_rgba(255,255,255,1)]"
                }`}
              >
                <svg
                  className="h-[18px] w-[18px] xl:h-5 xl:w-5 text-[#1A1816] transition-all duration-200 drop-shadow-[0_2px_4px_rgba(26,24,22,0.32)] group-hover:scale-105 group-hover:drop-shadow-[0_4px_8px_rgba(74,49,29,0.45)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient
                      id="darkOakWishlist3D"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#D4A373" />
                      <stop offset="25%" stopColor="#9C6638" />
                      <stop offset="65%" stopColor="#4A311D" />
                      <stop offset="100%" stopColor="#1E1612" />
                    </linearGradient>
                    <linearGradient
                      id="darkOakWishlistFill3D"
                      x1="0%"
                      y1="0%"
                      x2="0%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#8C5E35" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#1E1612" stopOpacity="0.1" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                    stroke="url(#darkOakWishlist3D)"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                    fill="url(#darkOakWishlistFill3D)"
                  />
                  <path
                    d="M5.5 6.5C5.5 5 6.5 4.2 7.5 4.2"
                    stroke="#FFF8EE"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeOpacity="0.9"
                  />
                </svg>

                {wishlistCount > 0 ? (
                  <span
                    className="absolute -top-1 -right-1 flex h-4 min-w-4 sm:h-4.5 sm:min-w-4.5 items-center justify-center rounded-full bg-[#8C5E35] px-1 text-[9px] sm:text-[10px] font-bold text-white shadow-md ring-2 ring-[#FAF7F2] transition-transform duration-200 group-hover:scale-110"
                    aria-hidden="true"
                  >
                    {wishlistCount}
                  </span>
                ) : null}
              </button>

              {wishlistOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2] p-4 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150 whitespace-normal"
                  role="dialog"
                  aria-label="Saved Favourites"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[#EAE3D6]">
                    <div className="flex items-center gap-2">
                      <svg
                        className="h-4 w-4 text-[#8C5E35]"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                      >
                        <path
                          fillRule="evenodd"
                          d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 17.657l-6.828-6.829a4 4 0 010-5.656z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <h3 className="font-serif text-sm font-semibold text-[#1A1816]">
                        Saved Favourites
                      </h3>
                      {wishlistCount > 0 ? (
                        <span className="rounded-full bg-[#8C5E35]/15 px-2 py-0.5 text-[10px] font-bold text-[#8C5E35]">
                          {wishlistCount}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => setWishlistOpen(false)}
                      className="text-xs text-[#2C2926]/60 hover:text-[#1A1816] p-1 rounded-md"
                      aria-label="Close wishlist dialog"
                    >
                      ✕
                    </button>
                  </div>

                  {wishlistItems.length === 0 ? (
                    <div className="py-5 text-center">
                      <p className="text-xs text-[#2C2926]/80 leading-relaxed">
                        Your wishlist is currently empty. Explore our handcrafted
                        collections to save your favourite furniture pieces.
                      </p>
                      <Link
                        href="/beds/"
                        onClick={() => setWishlistOpen(false)}
                        className="mt-3.5 inline-flex items-center justify-center rounded-xl bg-[#8C5E35] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#724B2A]"
                      >
                        Explore Beds Collection
                      </Link>
                    </div>
                  ) : (
                    <div className="pt-2">
                      <ul className="max-h-72 overflow-y-auto divide-y divide-[#EAE3D6]/70 pr-1 space-y-1">
                        {wishlistItems.map((item) => (
                          <li
                            key={item.slug}
                            className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1 group"
                          >
                            <Link
                              href={`/products/${item.slug}/`}
                              onClick={() => setWishlistOpen(false)}
                              className="flex flex-1 min-w-0 items-center gap-2.5"
                            >
                              {item.image ? (
                                <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#EAE3D6] bg-[#FAF7F2]">
                                  <Image
                                    src={item.image}
                                    alt={item.name}
                                    fill
                                    sizes="40px"
                                    className="object-cover"
                                  />
                                </span>
                              ) : null}
                              <span className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-[#1A1816] transition-colors group-hover:text-[#8C5E35] truncate">
                                  {item.name}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs font-bold text-[#8C5E35]">
                                    {formatPrice(item.price)}
                                  </span>
                                  {item.section ? (
                                    <span className="text-[10px] text-[#2C2926]/60 uppercase tracking-wider">
                                      • {item.section}
                                    </span>
                                  ) : null}
                                </div>
                              </span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeWishlistItem(item.slug)}
                              aria-label={`Remove ${item.name} from wishlist`}
                              title={`Remove ${item.name} from wishlist`}
                              className="p-1.5 text-[#2C2926]/40 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                            >
                              <svg
                                className="h-3.5 w-3.5"
                                fill="none"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth={2}
                                aria-hidden="true"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  d="M6 18L18 6M6 6l12 12"
                                />
                              </svg>
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 pt-3 border-t border-[#EAE3D6] flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => clearWishlist()}
                          className="text-[11px] font-medium text-[#2C2926]/70 hover:text-red-700 transition-colors"
                        >
                          Clear Wishlist
                        </button>
                        <Link
                          href="/beds/"
                          onClick={() => setWishlistOpen(false)}
                          className="inline-flex items-center justify-center rounded-lg bg-[#8C5E35] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#724B2A]"
                        >
                          Browse Beds
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. 3D Account / Profile Icon */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountOpen((prev) => !prev);
                  setSearchOpen(false);
                  setWishlistOpen(false);
                  setActiveDropdown(null);
                }}
                aria-expanded={accountOpen}
                aria-label="Account and store administration"
                className={`group relative flex h-9 w-9 sm:h-10 sm:w-10 xl:h-10 xl:w-10 items-center justify-center rounded-xl border transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/40 ${
                  accountOpen
                    ? "border-[#8C5E35] bg-[#F2ECE1] shadow-[0_3px_10px_rgba(140,94,53,0.25)]"
                    : "border-[#EAE3D6]/90 bg-[#FAF7F2] shadow-[0_2px_5px_rgba(26,24,22,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-[#DCD5C8] hover:bg-[#F5EFE6] hover:shadow-[0_4px_12px_rgba(74,49,29,0.22),inset_0_1px_0_rgba(255,255,255,1)]"
                }`}
              >
                <svg
                  className="h-[18px] w-[18px] xl:h-5 xl:w-5 text-[#1A1816] transition-all duration-200 drop-shadow-[0_2px_4px_rgba(26,24,22,0.32)] group-hover:scale-105 group-hover:drop-shadow-[0_4px_8px_rgba(74,49,29,0.45)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient
                      id="darkOakAccount3D"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#D4A373" />
                      <stop offset="25%" stopColor="#9C6638" />
                      <stop offset="65%" stopColor="#4A311D" />
                      <stop offset="100%" stopColor="#1E1612" />
                    </linearGradient>
                    <linearGradient
                      id="darkOakAccountFill3D"
                      x1="0%"
                      y1="0%"
                      x2="0%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#8C5E35" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#1E1612" stopOpacity="0.08" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="12"
                    cy="7.5"
                    r="4.2"
                    stroke="url(#darkOakAccount3D)"
                    strokeWidth="2.6"
                    fill="url(#darkOakAccountFill3D)"
                  />
                  <path
                    d="M10 5.2a3 3 0 0 1 4 0"
                    stroke="#FFF8EE"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeOpacity="0.9"
                  />
                  <path
                    d="M4.5 20c0-4.1 3.4-7 7.5-7s7.5 2.9 7.5 7"
                    stroke="url(#darkOakAccount3D)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>

              {accountOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2] p-2.5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150 whitespace-normal"
                  role="menu"
                  aria-label="Account options"
                >
                  {customer ? (
                    <>
                      <div className="px-3 py-2 border-b border-[#EAE3D6] mb-1.5">
                        <p className="font-serif text-xs font-semibold text-[#1A1816]">
                          Hi, {customer.firstName || "Customer"}
                        </p>
                        <p className="text-[11px] text-[#2C2926]/65 truncate">
                          {customer.email}
                        </p>
                      </div>

                      <Link
                        href="/account/"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#2C2926] transition hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                      >
                        <svg
                          className="h-4 w-4 text-[#8C5E35]"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                          />
                        </svg>
                        <span>My Account</span>
                      </Link>

                      <Link
                        href="/account/orders/"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#2C2926] transition hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                      >
                        <svg
                          className="h-4 w-4 text-[#8C5E35]"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                          />
                        </svg>
                        <span>Order History</span>
                      </Link>

                      <Link
                        href="/track-order/"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#2C2926] transition hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                      >
                        <svg
                          className="h-4 w-4 text-[#8C5E35]"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
                          />
                        </svg>
                        <span>Track an Order</span>
                      </Link>

                      <div className="mt-1.5 pt-1.5 border-t border-[#EAE3D6]">
                        <button
                          type="button"
                          onClick={handleSignOut}
                          disabled={signingOut}
                          role="menuitem"
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50 hover:text-red-900 text-left disabled:opacity-50"
                        >
                          <svg
                            className="h-4 w-4 text-red-600"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                            />
                          </svg>
                          <span>{signingOut ? "Signing out…" : "Sign Out"}</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-3 py-2 border-b border-[#EAE3D6] mb-1.5">
                        <p className="font-serif text-xs font-semibold text-[#1A1816]">
                          Welcome to Baileys
                        </p>
                        <p className="text-[11px] text-[#2C2926]/65">
                          Sign in to access your bespoke orders
                        </p>
                      </div>

                      <div className="p-1">
                        <Link
                          href="/login/"
                          role="menuitem"
                          className="flex items-center justify-center rounded-xl bg-[#8C5E35] px-3 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#724B29] text-center"
                        >
                          Sign In
                        </Link>
                      </div>

                      <Link
                        href="/register/"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#2C2926] transition hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                      >
                        <svg
                          className="h-4 w-4 text-[#8C5E35]"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                          />
                        </svg>
                        <span>Create an Account</span>
                      </Link>

                      <Link
                        href="/track-order/"
                        role="menuitem"
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#2C2926] transition hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                      >
                        <svg
                          className="h-4 w-4 text-[#8C5E35]"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
                          />
                        </svg>
                        <span>Track Your Order</span>
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 4. 3D Shopping Bag / Cart Icon */}
            <Link
              href="/basket/"
              onClick={closeAllPopovers}
              aria-label={`Shopping bag${hydrated ? `, ${itemCount} item${itemCount === 1 ? "" : "s"}` : ""}`}
              className="group relative flex h-9 w-9 sm:h-10 sm:w-10 xl:h-10 xl:w-10 items-center justify-center rounded-xl border border-[#EAE3D6]/90 bg-[#FAF7F2] text-[#2C2926] shadow-[0_2px_5px_rgba(26,24,22,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#DCD5C8] hover:bg-[#F5EFE6] hover:shadow-[0_4px_12px_rgba(74,49,29,0.22),inset_0_1px_0_rgba(255,255,255,1)] active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/40"
            >
              <svg
                className="h-[18px] w-[18px] xl:h-5 xl:w-5 text-[#1A1816] transition-all duration-200 drop-shadow-[0_2px_4px_rgba(26,24,22,0.32)] group-hover:scale-105 group-hover:drop-shadow-[0_4px_8px_rgba(74,49,29,0.45)]"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="darkOakBag3D"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#D4A373" />
                    <stop offset="25%" stopColor="#9C6638" />
                    <stop offset="65%" stopColor="#4A311D" />
                    <stop offset="100%" stopColor="#1E1612" />
                  </linearGradient>
                  <linearGradient
                    id="darkOakBagFill3D"
                    x1="0%"
                    y1="0%"
                    x2="0%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#8C5E35" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#1E1612" stopOpacity="0.1" />
                  </linearGradient>
                </defs>
                <path
                  d="M5 9h14l1.2 11.5H3.8L5 9z"
                  stroke="url(#darkOakBag3D)"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                  fill="url(#darkOakBagFill3D)"
                />
                <path
                  d="M8.5 9V6.2a3.5 3.5 0 0 1 7 0V9"
                  stroke="url(#darkOakBag3D)"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
                <path
                  d="M10.5 4.2a2 2 0 0 1 3 0"
                  stroke="#FFF8EE"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeOpacity="0.9"
                />
              </svg>

              <span
                className="absolute -top-1 -right-1 sm:-top-1.5 sm:-right-1.5 flex h-4 min-w-4 sm:h-4.5 sm:min-w-4.5 items-center justify-center rounded-full bg-[#8C5E35] px-1 text-[9px] sm:text-[10px] font-bold text-white shadow-md ring-2 ring-[#FAF7F2] transition-transform duration-200 group-hover:scale-110"
                aria-hidden="true"
              >
                {hydrated ? itemCount : 0}
              </span>
            </Link>

            {/* Mobile Hamburger Menu Toggle */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen((prev) => !prev);
                closeAllPopovers();
              }}
              className="inline-flex h-9 w-9 sm:h-10 sm:w-10 xl:h-10 xl:w-10 items-center justify-center rounded-xl border border-[#EAE3D6]/90 bg-[#FAF7F2] text-[#2C2926] shadow-[0_2px_5px_rgba(26,24,22,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] transition-colors hover:bg-[#F2ECE1] hover:text-[#1A1816] focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/40 lg:hidden"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-menu"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            >
              <svg
                className="h-[18px] w-[18px] sm:h-5 sm:w-5 text-[#1A1816]"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.4}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                {mobileMenuOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Expandable Search Flyout Bar */}
        {searchOpen && (
          <div
            className="border-t border-b border-[#EAE3D6] bg-[#FAF7F2] px-4 py-4 shadow-xl transition-all"
            role="search"
          >
            <div className="mx-auto max-w-4xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (searchQuery.trim()) {
                    router.push(
                      `/search/?q=${encodeURIComponent(searchQuery.trim())}`
                    );
                    setSearchOpen(false);
                  }
                }}
                className="relative flex items-center"
              >
                <input
                  type="search"
                  autoFocus
                  placeholder="Search handcrafted beds, sofas, mattresses, wardrobes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-2xl border border-[#DCD5C8] bg-white px-5 py-3.5 pr-24 text-sm text-[#1A1816] placeholder:text-[#2C2926]/50 shadow-sm outline-none transition focus:border-[#8C5E35] focus:ring-2 focus:ring-[#8C5E35]/20"
                />
                <button
                  type="submit"
                  className="absolute right-2.5 rounded-xl bg-[#8C5E35] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#724B2A]"
                >
                  Search
                </button>
              </form>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#2C2926]/75">
                <span className="font-semibold text-[#8C5E35]">Popular:</span>
                {[
                  "Beds",
                  "Sofas",
                  "Mattresses",
                  "Wardrobes",
                  "Dining Tables",
                ].map((term) => (
                  <Link
                    key={term}
                    href={`/${term.toLowerCase().replace(" ", "-")}/`}
                    onClick={closeAllPopovers}
                    className="rounded-lg border border-[#EAE3D6] bg-white px-2.5 py-1 text-xs text-[#2C2926] transition hover:border-[#8C5E35] hover:text-[#8C5E35]"
                  >
                    {term}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. Mobile Responsive Navigation Drawer with Accordions */}
        {mobileMenuOpen ? (
          <div
            id="mobile-navigation-menu"
            className="fixed inset-x-0 top-[calc(4.5rem+1px)] max-h-[calc(100vh-4.5rem)] overflow-y-auto border-b border-[#EAE3D6] bg-[#FAF7F2] shadow-2xl lg:hidden"
          >
            <div className="space-y-1.5 px-4 py-5 sm:px-6">
              <p className="px-3 text-xs font-bold tracking-wider text-[#8C5E35] uppercase mb-2">
                Collections & Categories
              </p>

              {navigationCategories.map((category) => {
                const active = isCategoryActive(category.href);
                const hasDropdown = Boolean(category.sections?.length);
                const isAccordionOpen = Boolean(
                  openMobileAccordions[category.name]
                );

                if (!hasDropdown) {
                  return (
                    <Link
                      key={category.href}
                      href={category.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between rounded-xl px-3 py-3 text-base font-medium transition-colors ${
                        active
                          ? "bg-[#F2ECE1] font-semibold text-[#8C5E35]"
                          : "text-[#2C2926] hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                      }`}
                    >
                      <span>{category.name}</span>
                      <span className="text-[#8C5E35]" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  );
                }

                return (
                  <div
                    key={category.href}
                    className="rounded-xl border border-[#EAE3D6]/70 bg-white/60 overflow-hidden"
                  >
                    {/* Accordion Toggle Header */}
                    <button
                      type="button"
                      onClick={() => toggleMobileAccordion(category.name)}
                      aria-expanded={isAccordionOpen}
                      className={`w-full flex items-center justify-between px-3.5 py-3 text-left font-medium text-base transition-colors ${
                        active || isAccordionOpen
                          ? "text-[#8C5E35] font-semibold bg-[#F2ECE1]/40"
                          : "text-[#2C2926] hover:bg-[#F2ECE1]/30"
                      }`}
                    >
                      <span>{category.name}</span>
                      <svg
                        className={`h-4 w-4 text-[#8C5E35] transition-transform duration-200 ${
                          isAccordionOpen ? "rotate-180" : ""
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>

                    {/* Accordion Sub-links Body */}
                    {isAccordionOpen && (
                      <div className="px-3 pb-3 pt-1 space-y-2 border-t border-[#EAE3D6]/50 bg-[#FAF7F2]/50 animate-in fade-in duration-150">
                        {category.sections?.map((sec, secIdx) => (
                          <div key={sec.title ?? secIdx} className="space-y-1">
                            {sec.title && (
                              <p className="px-2 pt-1 text-[11px] font-bold tracking-wider text-[#8C5E35] uppercase">
                                {sec.title}
                              </p>
                            )}
                            <div className="space-y-0.5">
                              {sec.links.map((link) => {
                                const isSubActive = pathname === link.href;
                                return (
                                  <Link
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs sm:text-sm transition-colors ${
                                      isSubActive
                                        ? "bg-[#F2ECE1] font-semibold text-[#8C5E35]"
                                        : "font-medium text-[#2C2926] hover:bg-[#F2ECE1] hover:text-[#8C5E35]"
                                    }`}
                                  >
                                    <span>{link.name}</span>
                                    <span
                                      className="text-xs text-[#8C5E35]/70"
                                      aria-hidden="true"
                                    >
                                      →
                                    </span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        ))}

                        {/* View All Collection Link in Accordion */}
                        <div className="pt-1.5 border-t border-[#EAE3D6]/60">
                          <Link
                            href={category.href}
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center justify-between rounded-lg bg-[#F2ECE1] px-2.5 py-2 text-xs font-semibold text-[#8C5E35] transition hover:bg-[#EAE3D6]"
                          >
                            <span>
                              {category.viewAllText ??
                                `View All ${category.name}`}
                            </span>
                            <span aria-hidden="true">→</span>
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Utility Links */}
              <div className="my-4 space-y-2 border-t border-[#EAE3D6] pt-4">
                {customer ? (
                  <>
                    <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE3D6]">
                      <p className="text-xs font-semibold text-[#1A1816]">
                        Signed in as {customer.firstName || "Customer"}
                      </p>
                      <p className="text-[11px] text-[#2C2926]/60 truncate">
                        {customer.email}
                      </p>
                    </div>

                    <Link
                      href="/account/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#DCD5C8] bg-white px-3 py-3 text-sm font-semibold text-[#1A1816] transition hover:bg-[#F2ECE1]"
                    >
                      <svg
                        className="h-4 w-4 text-[#8C5E35]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        />
                      </svg>
                      <span>My Account</span>
                    </Link>

                    <Link
                      href="/account/orders/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#DCD5C8] bg-white px-3 py-3 text-sm font-semibold text-[#1A1816] transition hover:bg-[#F2ECE1]"
                    >
                      <svg
                        className="h-4 w-4 text-[#8C5E35]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                        />
                      </svg>
                      <span>Order History</span>
                    </Link>

                    <Link
                      href="/track-order/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#DCD5C8] bg-white px-3 py-3 text-sm font-semibold text-[#1A1816] transition hover:bg-[#F2ECE1]"
                    >
                      <svg
                        className="h-4 w-4 text-[#8C5E35]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
                        />
                      </svg>
                      <span>Track Your Delivery</span>
                    </Link>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                    >
                      {signingOut ? "Signing out…" : "Sign Out"}
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#8C5E35] px-3 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-[#724B29]"
                    >
                      <span>Sign In</span>
                    </Link>

                    <Link
                      href="/register/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#DCD5C8] bg-white px-3 py-3 text-sm font-semibold text-[#1A1816] transition hover:bg-[#F2ECE1]"
                    >
                      <svg
                        className="h-4 w-4 text-[#8C5E35]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                        />
                      </svg>
                      <span>Create an Account</span>
                    </Link>

                    <Link
                      href="/track-order/"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#DCD5C8] bg-white px-3 py-3 text-sm font-semibold text-[#1A1816] transition hover:bg-[#F2ECE1]"
                    >
                      <svg
                        className="h-4 w-4 text-[#8C5E35]"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
                        />
                      </svg>
                      <span>Track Your Delivery</span>
                    </Link>
                  </>
                )}
              </div>

              {/* Delivery highlight in Heritage Green */}
              <div className="rounded-xl border border-[#2B4336]/20 bg-[#192721] p-3 text-xs leading-5 text-[#E8E4DC]">
                <p className="font-semibold text-white">
                  Room of Choice Delivery
                </p>
                <p className="mt-0.5 text-[#E8E4DC]/85">
                  Our professional 2-man team delivers directly to your room of
                  choice across our UK delivery areas.
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </header>
    </>
  );
}

export default SiteHeader;
