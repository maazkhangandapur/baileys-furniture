"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import { formatPrice } from "@/lib/catalogue/filtering";
import type { CatalogueSection } from "@/types/database";

interface SlideData {
  readonly id: string;
  readonly section: CatalogueSection;
  readonly tag: string;
  readonly headline: string;
  readonly subtitle: string;
  readonly ctaText: string;
  readonly ctaHref: string;
  readonly secondaryText: string;
  readonly secondaryHref: string;
  readonly paymentCue: string;
  readonly imageSrc: string;
  readonly fallbackGradient: string;
  readonly accentColor: string;
}

const SLIDES: readonly SlideData[] = [
  {
    id: "beds",
    section: "Beds",
    tag: "British Craftsmanship",
    headline: "Handcrafted Luxury Beds",
    subtitle:
      "Bespoke upholstery, custom headboards, and built-in ottoman storage made to order.",
    ctaText: "Shop Beds",
    ctaHref: "/beds/",
    secondaryText: "Browse Collections",
    secondaryHref: "#collections",
    paymentCue: "Card & Wallets Accepted",
    imageSrc: "/images/hero/slide-beds.webp",
    fallbackGradient: "from-[#181C1A] via-[#242A27] to-[#151716]",
    accentColor: "#C9A27E",
  },
  {
    id: "sofas",
    section: "Sofas",
    tag: "Contemporary British Living",
    headline: "Curated Living & Sofas",
    subtitle:
      "Timeless fabric sofas and corner suites designed for everyday British home comfort.",
    ctaText: "Explore Sofas",
    ctaHref: "/sofas/",
    secondaryText: "Delivery & Payment Info",
    secondaryHref: "/faq/",
    paymentCue: "UK Delivery from £10",
    imageSrc: "/images/hero/slide-sofas.webp",
    fallbackGradient: "from-[#1E1B18] via-[#2A2521] to-[#161413]",
    accentColor: "#D4A373",
  },
  {
    id: "mattresses",
    section: "Mattresses",
    tag: "Orthopaedic & Pocket Sprung",
    headline: "Pocket Sprung Mattresses",
    subtitle:
      "2-year manufacturing warranty, breathable comfort layers, and UK delivery from £10.",
    ctaText: "Shop Mattresses",
    ctaHref: "/mattresses/",
    secondaryText: "2-Year Warranty & Sizes",
    secondaryHref: "/faq/",
    paymentCue: "Card & Wallets Accepted",
    imageSrc: "/images/hero/slide-delivery.webp",
    fallbackGradient: "from-[#131F19] via-[#1D2E25] to-[#101713]",
    accentColor: "#A3B899",
  },
] as const;

const AUTOPLAY_INTERVAL = 6500;

type HeroSliderProps = Readonly<{
  sectionPrices?: Partial<Record<CatalogueSection, number>>;
}>;

export function HeroSlider({ sectionPrices }: HeroSliderProps) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<number, boolean>>({});

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const totalSlides = SLIDES.length;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  const goToSlide = useCallback((index: number) => {
    setCurrentSlide(index);
  }, []);

  // Autoplay with pause-on-hover/touch and reduced-motion opt-out
  useEffect(() => {
    if (isPaused || prefersReducedMotion) return;

    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % totalSlides);
    }, AUTOPLAY_INTERVAL);

    return () => clearInterval(timer);
  }, [isPaused, prefersReducedMotion, totalSlides]);

  // Touch handlers for mobile swipe navigation
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    setIsPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    setIsPaused(false);
    if (touchStartX.current === null) return;

    const currentX = e.changedTouches[0].clientX;
    const currentY = e.changedTouches[0].clientY;
    const diffX = touchStartX.current - currentX;
    const diffY = (touchStartY.current ?? 0) - currentY;

    // Minimum 45px swipe threshold with horizontal dominance
    if (Math.abs(diffX) > 45 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX > 0) {
        nextSlide();
      } else {
        prevSlide();
      }
    }

    touchStartX.current = null;
    touchStartY.current = null;
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      prevSlide();
    } else if (e.key === "ArrowRight") {
      nextSlide();
    }
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured Collections and UK Delivery Services"
      className="relative w-full overflow-hidden bg-[#141816] h-[520px] sm:h-[600px] lg:h-[660px] select-none outline-none"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Slides Container */}
      <div className="relative h-full w-full">
        {SLIDES.map((slide, index) => {
          const isActive = index === currentSlide;
          const hasImageError = imageErrors[index] ?? false;
          const minPricePence = sectionPrices?.[slide.section];

          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${totalSlides}: ${slide.headline}`}
              aria-hidden={!isActive}
              className={`absolute inset-0 h-full w-full ${
                prefersReducedMotion
                  ? "transition-none"
                  : "transition-opacity duration-1000 ease-in-out"
              } ${
                isActive
                  ? "opacity-100 z-10 pointer-events-auto"
                  : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              {/* Slide Background Visual: Fallback Gradient + WebP Image */}
              <div
                className={`absolute inset-0 h-full w-full bg-gradient-to-br ${slide.fallbackGradient}`}
              >
                {!hasImageError && (
                  <div
                    className={`relative h-full w-full ${
                      prefersReducedMotion
                        ? ""
                        : "transition-transform duration-[6500ms] ease-out"
                    } ${
                      !prefersReducedMotion && isActive
                        ? "scale-105"
                        : "scale-100"
                    }`}
                  >
                    <Image
                      src={slide.imageSrc}
                      alt={slide.headline}
                      fill
                      priority={index === 0}
                      loading="eager"
                      sizes="100vw"
                      className="object-cover object-center"
                      onError={() => {
                        setImageErrors((prev) => ({ ...prev, [index]: true }));
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Luxury Scrim Overlays for Contrast & Readability */}
              <div
                className="absolute inset-0 bg-gradient-to-r from-[#111A15]/94 via-[#192721]/72 to-[#192721]/20 sm:from-[#111A15]/88 sm:via-[#192721]/52 sm:to-transparent pointer-events-none"
                aria-hidden="true"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#101613]/90 via-transparent to-black/30 pointer-events-none"
                aria-hidden="true"
              />

              {/* Slide Content Layer (safe inset prevents side arrow overlap on sm+) */}
              <div className="relative z-10 mx-auto flex h-full max-w-7xl items-center px-6 pb-14 sm:px-20 sm:pb-10 lg:px-24">
                <div className="max-w-2xl text-left">
                  {/* Eyebrow & UK Price / COD Cue */}
                  <div className="mb-3.5 sm:mb-4 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#FAF7F2] backdrop-blur-md">
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: slide.accentColor }}
                        aria-hidden="true"
                      />
                      <span>{slide.tag}</span>
                    </span>

                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/45 bg-[#14201B]/85 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-[#FAF7F2] backdrop-blur-md">
                      {minPricePence ? (
                        <>
                          <span className="text-[#E6C767]">
                            From {formatPrice(minPricePence)}
                          </span>
                          <span aria-hidden="true" className="text-white/35">
                            ·
                          </span>
                        </>
                      ) : null}
                      <span>{slide.paymentCue}</span>
                    </span>
                  </div>

                  {/* Single Semantic H1 on Active Slide; H2 on Inactive Slides */}
                  {isActive ? (
                    <h1 className="font-serif text-4xl font-semibold tracking-[-0.015em] text-white sm:text-5xl lg:text-6xl xl:text-[4rem] leading-[1.06] drop-shadow-xs">
                      {slide.headline}
                    </h1>
                  ) : (
                    <h2 className="font-serif text-4xl font-semibold tracking-[-0.015em] text-white sm:text-5xl lg:text-6xl xl:text-[4rem] leading-[1.06] drop-shadow-xs">
                      {slide.headline}
                    </h2>
                  )}

                  {/* Subtitle */}
                  <p className="mt-3.5 sm:mt-5 text-sm sm:text-base lg:text-lg font-normal leading-relaxed text-[#FAF7F2]/90 max-w-xl">
                    {slide.subtitle}
                  </p>

                  {/* Primary & Secondary Call to Action Buttons */}
                  <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-3 sm:gap-4">
                    <Link
                      href={slide.ctaHref}
                      tabIndex={isActive ? undefined : -1}
                      className="group inline-flex items-center justify-center gap-2.5 rounded-full border border-[#8C5E35] bg-[#8C5E35] px-6 py-3 sm:px-7 sm:py-3.5 text-sm sm:text-base font-medium text-white shadow-xl transition-all duration-300 hover:bg-[#724B2A] hover:border-[#724B2A] hover:scale-[1.02] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/60"
                    >
                      <span>{slide.ctaText}</span>
                      <svg
                        className="h-4 w-4 transition-transform group-hover:translate-x-1"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M14 5l7 7m0 0l-7 7m7-7H3"
                        />
                      </svg>
                    </Link>

                    <Link
                      href={slide.secondaryHref}
                      tabIndex={isActive ? undefined : -1}
                      className="inline-flex items-center justify-center rounded-full border border-white/25 bg-black/25 px-5 py-3 sm:py-3.5 text-xs sm:text-sm font-medium text-[#FAF7F2] backdrop-blur-md transition-colors hover:border-white/50 hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/40"
                    >
                      {slide.secondaryText}
                    </Link>

                    {/* Quick Indicator Badge */}
                    <span className="hidden md:inline-flex items-center gap-1.5 text-xs tracking-wider text-[#FAF7F2]/60 uppercase font-mono">
                      <span>0{index + 1}</span>
                      <span>/</span>
                      <span>0{totalSlides}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tablet/Desktop Side Arrow Controls (hidden below sm so 375px text is unobstructed) */}
      <button
        type="button"
        onClick={prevSlide}
        aria-label="Previous slide"
        className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-20 h-11 w-11 lg:h-12 lg:w-12 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white/90 backdrop-blur-md transition-all duration-200 hover:bg-white/25 hover:text-white hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/60 shadow-lg"
      >
        <svg
          className="h-5 w-5 lg:h-6 lg:w-6"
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
      </button>

      <button
        type="button"
        onClick={nextSlide}
        aria-label="Next slide"
        className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-20 h-11 w-11 lg:h-12 lg:w-12 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white/90 backdrop-blur-md transition-all duration-200 hover:bg-white/25 hover:text-white hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/60 shadow-lg"
      >
        <svg
          className="h-5 w-5 lg:h-6 lg:w-6"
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
      </button>

      {/* Bottom Indicator Bar + Mobile Prev/Next Controls */}
      <div className="absolute bottom-5 sm:bottom-7 left-0 right-0 z-20 flex items-center justify-center gap-3 px-4">
        <button
          type="button"
          onClick={prevSlide}
          aria-label="Previous slide (mobile)"
          className="flex sm:hidden h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white/90 backdrop-blur-md transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/60"
        >
          <svg
            className="h-4 w-4"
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
        </button>

        <div
          className="flex items-center gap-2.5 sm:gap-3"
          role="tablist"
          aria-label="Slide Selection"
        >
          {SLIDES.map((slide, index) => {
            const isActive = index === currentSlide;

            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Go to slide ${index + 1}: ${slide.headline}`}
                onClick={() => goToSlide(index)}
                className="group relative h-1.5 w-10 sm:w-16 rounded-full overflow-hidden bg-white/25 backdrop-blur-sm transition-all hover:bg-white/40 focus:outline-none focus:ring-2 focus:ring-white/50"
              >
                {isActive ? (
                  prefersReducedMotion ? (
                    <span
                      className="absolute inset-0 block rounded-full bg-white"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      key={`progress-${currentSlide}`}
                      className="absolute inset-y-0 left-0 bg-white rounded-full origin-left block"
                      style={{
                        animation: `heroProgress ${AUTOPLAY_INTERVAL}ms linear forwards`,
                        animationPlayState: isPaused ? "paused" : "running",
                      }}
                      aria-hidden="true"
                    />
                  )
                ) : (
                  <span
                    className={`absolute inset-0 block rounded-full transition-opacity ${
                      index < currentSlide ? "bg-white/70" : "bg-transparent"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={nextSlide}
          aria-label="Next slide (mobile)"
          className="flex sm:hidden h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white/90 backdrop-blur-md transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-[#8C5E35]/60"
        >
          <svg
            className="h-4 w-4"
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
        </button>
      </div>
    </section>
  );
}
