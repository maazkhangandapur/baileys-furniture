"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

import { Container } from "@/components/ui/container";
import {
  hasConfirmedCompanyNumber,
  hasStreetRegisteredAddress,
  UK_LEGAL_CONFIG,
} from "@/config/legal";

const subscribeNoop = () => () => {};
const getClientYear = () => new Date().getFullYear();
const getServerYear = () => 2026;

const collectionsLinks = [
  { label: "Handcrafted Beds", href: "/beds/" },
  { label: "Pocket & Orthopaedic Mattresses", href: "/mattresses/" },
  { label: "Wardrobes & Bedroom Sets", href: "/wardrobes/" },
  { label: "Living & Corner Sofas", href: "/sofas/" },
  { label: "Convertible Sofa Beds", href: "/sofa-beds/" },
  { label: "Dining Sets & Tables", href: "/dining-tables/" },
  { label: "Occasional Accent Furniture", href: "/occasional-furniture/" },
];

const customerCareLinks = [
  { label: "Track Your Order", href: "/track-order/" },
  { label: "Delivery Information & Postcode Check", href: "/track-order/" },
  { label: "Returns & Cancellations", href: "/returns/" },
  { label: "Frequently Asked Questions", href: "/faq/" },
];

const legalPolicyLinks = [
  { label: "Privacy Policy", href: "/privacy-policy/" },
  { label: "Terms & Conditions", href: "/terms/" },
  { label: "Returns Policy", href: "/returns/" },
  { label: "FAQs", href: "/faq/" },
];

const paymentMethods = [
  "Visa",
  "Mastercard",
  "Stripe",
  "Cash on Delivery",
];

export function SiteFooter() {
  const pathname = usePathname();
  const [openSection, setOpenSection] = useState<string | null>(null);

  const toggleSection = (section: string) => {
    setOpenSection((current) => (current === section ? null : section));
  };

  const currentYear = useSyncExternalStore(
    subscribeNoop,
    getClientYear,
    getServerYear,
  );

  // Hide storefront footer on all admin routes
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const showCompanyNumber = hasConfirmedCompanyNumber(
    UK_LEGAL_CONFIG.companyNumber,
  );
  const showStreetAddress = hasStreetRegisteredAddress(
    UK_LEGAL_CONFIG.registeredAddress,
  );

  return (
    <footer className="border-t border-[#253930] bg-[#192721] text-[#FAF7F2]">
      {/* 1. Value Props / Trust Strip */}
      <div className="border-b border-[#253930] py-8 sm:py-10">
        <Container>
          <div className="grid grid-cols-2 gap-6 sm:gap-8 lg:grid-cols-4">
            {/* Value 1: 2-Man Delivery */}
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#253930] bg-[#14201B] shadow-inner">
                <svg
                  className="h-5 w-5 text-[#D4AF37]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.25V3.375c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v10.875"
                  />
                </svg>
              </div>
              <div>
                <h3 className="font-serif text-xs sm:text-sm font-semibold text-[#FAF7F2]">
                  White Glove 2-Man Delivery
                </h3>
                <p className="mt-1 text-[11px] sm:text-xs text-[#FAF7F2]/65 leading-relaxed">
                  Room of choice setup available across mainland UK.
                </p>
              </div>
            </div>

            {/* Value 2: Cash on Delivery */}
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#253930] bg-[#14201B] shadow-inner">
                <svg
                  className="h-5 w-5 text-[#D4AF37]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6H2.25m0 0v10.5m0-10.5h19.5m0 0v10.5m0-10.5c0-.414-.336-.75-.75-.75H3.75m16.5 0V3.75A1.5 1.5 0 0018.75 2.25H5.25A1.5 1.5 0 003.75 3.75V4.5m16.5 12a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6.75A2.25 2.25 0 016 4.5h12a2.25 2.25 0 012.25 2.25v9.75z"
                  />
                  <circle cx="12" cy="11.5" r="2.5" />
                </svg>
              </div>
              <div>
                <h3 className="font-serif text-xs sm:text-sm font-semibold text-[#FAF7F2]">
                  Cash on Delivery Available
                </h3>
                <p className="mt-1 text-[11px] sm:text-xs text-[#FAF7F2]/65 leading-relaxed">
                  Flexible payment options on all eligible handcrafted ranges.
                </p>
              </div>
            </div>

            {/* Value 3: British Crafted Living */}
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#253930] bg-[#14201B] shadow-inner">
                <svg
                  className="h-5 w-5 text-[#D4AF37]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
                  />
                </svg>
              </div>
              <div>
                <h3 className="font-serif text-xs sm:text-sm font-semibold text-[#FAF7F2]">
                  British Crafted Living
                </h3>
                <p className="mt-1 text-[11px] sm:text-xs text-[#FAF7F2]/65 leading-relaxed">
                  Built with care and precision to exacting UK standards.
                </p>
              </div>
            </div>

            {/* Value 4: Customer Care */}
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#253930] bg-[#14201B] shadow-inner">
                <svg
                  className="h-5 w-5 text-[#D4AF37]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3.6-3.091c-.815.021-1.636.032-2.46.032-4.5 0-8.25-1.5-8.25-5.25V10.608c0-.97.616-1.813 1.5-2.097m14.31 0A8.966 8.966 0 0012 6c-3.15 0-5.91 1.05-7.31 2.511m14.31 0c.058.163.09.336.09.517v.006c0 .18-.032.354-.09.517m-14.31 0A1.875 1.875 0 003 10.608v.006c0 .181.032.354.09.517"
                  />
                </svg>
              </div>
              <div>
                <h3 className="font-serif text-xs sm:text-sm font-semibold text-[#FAF7F2]">
                  Dedicated Customer Care
                </h3>
                <p className="mt-1 text-[11px] sm:text-xs text-[#FAF7F2]/65 leading-relaxed">
                  Expert assistance available Monday to Saturday.
                </p>
              </div>
            </div>
          </div>
        </Container>
      </div>

      {/* 2. Main 4-Column Navigation Grid */}
      <div className="py-12 sm:py-16">
        <Container>
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-3 lg:gap-12">
            {/* Column 1: Brand & Bio */}
            <div className="space-y-4">
              <div className="flex flex-col">
                <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#FAF7F2]">
                  {UK_LEGAL_CONFIG.tradingName}
                </span>
                <span className="mt-1 text-[10px] font-bold tracking-[0.22em] text-[#D4AF37] uppercase">
                  British Crafted Living
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#FAF7F2]/75">
                Bespoke handcrafted beds, luxury pocket mattresses, curated living sofas,
                and precision-fitted wardrobes tailored for exceptional British home comfort.
              </p>
              <div className="pt-2 text-xs space-y-2 text-[#FAF7F2]/80">
                <p className="flex items-center gap-2">
                  <span className="text-[#D4AF37] font-semibold">Phone:</span>
                  <a
                    href={UK_LEGAL_CONFIG.supportPhoneHref}
                    className="hover:text-[#D4AF37] hover:underline transition-colors"
                  >
                    {UK_LEGAL_CONFIG.supportPhoneDisplay}
                  </a>
                  <span aria-hidden="true" className="text-[#253930]">
                    •
                  </span>
                  <a
                    href={UK_LEGAL_CONFIG.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#D4AF37] hover:underline transition-colors"
                  >
                    WhatsApp
                  </a>
                </p>
                <p className="flex items-center gap-2">
                  <span className="text-[#D4AF37] font-semibold">Email:</span>
                  <a
                    href={`mailto:${UK_LEGAL_CONFIG.supportEmail}`}
                    className="hover:text-[#D4AF37] hover:underline transition-colors"
                  >
                    {UK_LEGAL_CONFIG.supportEmail}
                  </a>
                </p>
                <p className="text-[11px] text-[#FAF7F2]/60 pt-1">
                  Service Hours: {UK_LEGAL_CONFIG.serviceHours}
                </p>
              </div>
            </div>

            {/* Column 2: Collections */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("collections")}
                className="flex w-full items-center justify-between font-serif text-sm font-semibold tracking-wider text-[#FAF7F2] uppercase sm:cursor-default"
                aria-expanded={openSection === "collections"}
              >
                <span>Collections</span>
                <svg
                  className={`h-4 w-4 text-[#D4AF37] transition-transform duration-200 sm:hidden ${
                    openSection === "collections" ? "rotate-180" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <ul
                className={`mt-4 space-y-2.5 text-xs text-[#FAF7F2]/70 sm:block ${
                  openSection === "collections" ? "block" : "hidden"
                }`}
              >
                {collectionsLinks.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="transition-colors duration-150 hover:text-[#D4AF37] hover:underline"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3: Customer Care & Services */}
            <div>
              <button
                type="button"
                onClick={() => toggleSection("care")}
                className="flex w-full items-center justify-between font-serif text-sm font-semibold tracking-wider text-[#FAF7F2] uppercase sm:cursor-default"
                aria-expanded={openSection === "care"}
              >
                <span>Customer Care</span>
                <svg
                  className={`h-4 w-4 text-[#D4AF37] transition-transform duration-200 sm:hidden ${
                    openSection === "care" ? "rotate-180" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              <ul
                className={`mt-4 space-y-2.5 text-xs text-[#FAF7F2]/70 sm:block ${
                  openSection === "care" ? "block" : "hidden"
                }`}
              >
                {customerCareLinks.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="transition-colors duration-150 hover:text-[#D4AF37] hover:underline"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </div>

      {/* 3. Unified Bottom Legal & Trust Bar */}
      <div className="border-t border-[#253930] py-7 sm:py-8">
        <Container>
          <div className="flex flex-col items-center justify-between gap-6 lg:flex-row lg:items-end">
            {/* Left: Primary Legal Line */}
            <div className="space-y-1.5 text-center text-xs leading-relaxed text-[#FAF7F2]/65 lg:text-left">
              <p>
                © {currentYear}{" "}
                <strong className="font-semibold text-[#FAF7F2]/85">
                  {UK_LEGAL_CONFIG.legalEntityName}
                </strong>
                {showCompanyNumber
                  ? ` · Company No: ${UK_LEGAL_CONFIG.companyNumber}`
                  : ""}
                {UK_LEGAL_CONFIG.vatNumber
                  ? ` · VAT No: ${UK_LEGAL_CONFIG.vatNumber}`
                  : ""}
                {" · "}Registered in England &amp; Wales
              </p>
              {showStreetAddress ? (
                <p className="text-[11px] text-[#FAF7F2]/55">
                  Registered Office: {UK_LEGAL_CONFIG.registeredAddress}
                </p>
              ) : null}
            </div>

            {/* Right: Payment Badges & Policy Links */}
            <div className="flex flex-col items-center gap-3.5 lg:items-end">
              <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-end">
                {paymentMethods.map((method) => (
                  <span
                    key={method}
                    className="rounded-md border border-[#253930] bg-[#14201B] px-2.5 py-1 text-[10px] font-medium tracking-wide text-[#FAF7F2]/80"
                  >
                    {method}
                  </span>
                ))}
              </div>

              <nav
                aria-label="Legal & Customer Policies"
                className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-[#FAF7F2]/65 lg:justify-end"
              >
                {legalPolicyLinks.map((link, index) => (
                  <span key={link.href} className="inline-flex items-center gap-3">
                    {index > 0 ? (
                      <span aria-hidden="true" className="text-[#253930]">
                        •
                      </span>
                    ) : null}
                    <Link
                      href={link.href}
                      className="transition-colors hover:text-[#D4AF37] hover:underline"
                    >
                      {link.label}
                    </Link>
                  </span>
                ))}
              </nav>
            </div>
          </div>
        </Container>
      </div>
    </footer>
  );
}
