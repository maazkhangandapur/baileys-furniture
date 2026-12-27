import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/layout/info-page-shell";
import { hasConfirmedCompanyNumber, UK_LEGAL_CONFIG } from "@/config/legal";
import { buildInfoPageMetadata } from "@/lib/seo/info-page-metadata";

export const metadata: Metadata = buildInfoPageMetadata({
  title: "Privacy Policy | Baileys Furniture",
  description:
    "How Baileys Furniture Ltd collects, stores, and protects your personal data under the UK GDPR and Data Protection Act 2018.",
  path: "/privacy-policy/",
});

export default function PrivacyPolicyPage() {
  const showCompanyNumber = hasConfirmedCompanyNumber(
    UK_LEGAL_CONFIG.companyNumber,
  );

  return (
    <InfoPageShell
      eyebrow="Legal & Compliance"
      title="Privacy Policy"
      lastUpdated={UK_LEGAL_CONFIG.policyLastUpdated}
      breadcrumbs={[{ href: "/", label: "Home" }, { label: "Privacy Policy" }]}
    >
      <div className="space-y-8 text-sm leading-7 text-[#2C2926]/90">
        <p>
          This Privacy Policy explains how{" "}
          <strong>{UK_LEGAL_CONFIG.legalEntityName}</strong>, trading as{" "}
          <strong>{UK_LEGAL_CONFIG.tradingName}</strong> (&ldquo;we&rdquo;,
          &ldquo;our&rdquo;, or &ldquo;us&rdquo;), collects and protects
          personal data when you browse{" "}
          <span className="font-medium text-[#1A1816]">
            baileysfurniture.co.uk
          </span>
          , configure furniture, place an order, or contact our UK customer care
          team. We process personal data in accordance with the UK General Data
          Protection Regulation (UK GDPR) and the Data Protection Act 2018.
        </p>

        <section aria-labelledby="privacy-controller">
          <h2
            id="privacy-controller"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            1. Data Controller
          </h2>
          <div className="mt-3 rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2]/70 p-4 sm:p-5 space-y-1.5 text-xs sm:text-sm">
            <p>
              <strong className="text-[#1A1816]">Controller:</strong>{" "}
              {UK_LEGAL_CONFIG.legalEntityName} (trading as{" "}
              {UK_LEGAL_CONFIG.tradingName})
            </p>
            {showCompanyNumber ? (
              <p>
                <strong className="text-[#1A1816]">Company Number:</strong>{" "}
                {UK_LEGAL_CONFIG.companyNumber}
              </p>
            ) : null}
            {UK_LEGAL_CONFIG.vatNumber ? (
              <p>
                <strong className="text-[#1A1816]">VAT Number:</strong>{" "}
                {UK_LEGAL_CONFIG.vatNumber}
              </p>
            ) : null}
            <p>
              <strong className="text-[#1A1816]">Registered Address:</strong>{" "}
              {UK_LEGAL_CONFIG.registeredAddress}
            </p>
            <p>
              <strong className="text-[#1A1816]">Telephone:</strong>{" "}
              <a
                href={UK_LEGAL_CONFIG.supportPhoneHref}
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                {UK_LEGAL_CONFIG.supportPhoneDisplay}
              </a>
            </p>
            <p>
              <strong className="text-[#1A1816]">
                Privacy &amp; Support Email:
              </strong>{" "}
              <a
                href={`mailto:${UK_LEGAL_CONFIG.supportEmail}`}
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                {UK_LEGAL_CONFIG.supportEmail}
              </a>
            </p>
          </div>
        </section>

        <section aria-labelledby="privacy-data-collected">
          <h2
            id="privacy-data-collected"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            2. Personal Data We Collect
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Checkout &amp; Delivery Contact Details:</strong> Your full
              name, email address, UK telephone number (used for same-day
              1-hour ETA notifications and the 30-minute driver arrival call),
              delivery address, postcode, property access details (floor level
              and lift access), selected product configurations, payment method
              (Card or Cash on Delivery), and order reference.
            </li>
            <li>
              <strong>Customer Account Details:</strong> If you sign up for an
              account via{" "}
              <Link
                href="/account/"
                className="font-medium text-[#724B2A] underline underline-offset-4"
              >
                My Account
              </Link>
              , we store your email address, saved name, telephone number, and
              default UK delivery address alongside your linked order history.
            </li>
            <li>
              <strong>Support, Phone &amp; Order Tracking:</strong> Messages you
              send by email, WhatsApp, or phone ({UK_LEGAL_CONFIG.supportPhoneDisplay})
              and order lookups submitted on{" "}
              <Link
                href="/track-order/"
                className="font-medium text-[#724B2A] underline underline-offset-4"
              >
                Track Order
              </Link>
              .
            </li>
            <li>
              <strong>Technical &amp; Security Data:</strong> IP rate-limiting
              and bot-verification signals processed transiently during checkout
              and account sign-in to protect against automated abuse.
            </li>
          </ul>
        </section>

        <section aria-labelledby="privacy-lawful-bases">
          <h2
            id="privacy-lawful-bases"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            3. Lawful Bases for Processing
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Performance of a Contract:</strong> To calculate postcode
              delivery fees, process Stripe Card or Cash on Delivery orders,
              coordinate arrival calls and delivery, and handle returns or
              warranty claims.
            </li>
            <li>
              <strong>Legal Obligation:</strong> To maintain statutory UK tax,
              HMRC accounting, and Consumer Rights Act 2015 records.
            </li>
            <li>
              <strong>Legitimate Interests:</strong> To secure checkout and
              authentication endpoints, prevent fraud, and respond promptly to
              customer enquiries.
            </li>
            <li>
              <strong>Consent:</strong> Where you voluntarily opt in or save
              preferences locally in your browser.
            </li>
          </ul>
        </section>

        <section aria-labelledby="privacy-processors">
          <h2
            id="privacy-processors"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            4. Service Providers &amp; Data Processors
          </h2>
          <p className="mt-3">
            We share personal data strictly as needed with vetted service
            providers under data processing safeguards:
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Stripe:</strong> Processes card payments and 3D Secure
              authentication securely. Raw card numbers never touch or get
              stored on {UK_LEGAL_CONFIG.tradingName} servers.
            </li>
            <li>
              <strong>Supabase:</strong> Provides encrypted cloud database
              hosting and customer authentication for orders, product catalogues,
              and account profiles.
            </li>
            <li>
              <strong>Resend:</strong> Sends transactional order confirmation
              and delivery status emails.
            </li>
            <li>
              <strong>Cloudflare Turnstile:</strong> Protects guest checkout
              against automated spam and bot submissions.
            </li>
            <li>
              <strong>UK Delivery Teams:</strong> Receive your name, UK address,
              access notes, and telephone number strictly to provide delivery ETA
              updates, driver arrival calls, and handover.
            </li>
          </ul>
        </section>

        <section aria-labelledby="privacy-cookies-storage">
          <h2
            id="privacy-cookies-storage"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            5. Essential Session Cookies &amp; Storage
          </h2>
          <p className="mt-3">
            We use strictly necessary cookies and browser storage to operate our
            storefront and checkout securely without third-party ad tracking:
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Order Session Cookie (</strong>
              <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono text-xs text-[#1A1816]">
                __Host-bf-order-session
              </code>{" "}
              /{" "}
              <code className="rounded bg-[#FAF7F2] px-1.5 py-0.5 font-mono text-xs text-[#1A1816]">
                bf-order-session
              </code>
              <strong>):</strong> A strictly necessary, HTTP-only signed cookie
              that binds your checkout session and preserves continuity across
              3D Secure bank redirects.
            </li>
            <li>
              <strong>Authentication Cookies:</strong> Strictly necessary
              Supabase session cookies when you sign into{" "}
              <Link
                href="/account/"
                className="font-medium text-[#724B2A] underline underline-offset-4"
              >
                My Account
              </Link>
              .
            </li>
            <li>
              <strong>Basket, Wishlist &amp; Checkout Draft Storage:</strong>{" "}
              Browser <code className="font-mono text-xs">localStorage</code>{" "}
              and <code className="font-mono text-xs">sessionStorage</code>{" "}
              retain your basket items, saved wishlist items, and temporary 3DS
              checkout recovery draft.
            </li>
          </ul>
        </section>

        <section aria-labelledby="privacy-retention">
          <h2
            id="privacy-retention"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            6. Data Retention
          </h2>
          <p className="mt-3">
            Order, transaction, and invoice records are retained for up to{" "}
            <strong>6 years</strong> following completion to comply with UK HMRC
            accounting and statutory warranty requirements. Registered customer
            profiles remain active until you request deletion.
          </p>
        </section>

        <section aria-labelledby="privacy-rights">
          <h2
            id="privacy-rights"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            7. Your UK GDPR Rights &amp; Complaints
          </h2>
          <p className="mt-3">
            Under the UK GDPR and Data Protection Act 2018, you have the right
            to request access to your personal data, correction of inaccurate
            details, erasure or restriction where legally applicable, and data
            portability.
          </p>
          <p className="mt-3">
            To exercise your rights, contact us at{" "}
            <a
              href={`mailto:${UK_LEGAL_CONFIG.supportEmail}`}
              className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
            >
              {UK_LEGAL_CONFIG.supportEmail}
            </a>{" "}
            or call{" "}
            <a
              href={UK_LEGAL_CONFIG.supportPhoneHref}
              className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
            >
              {UK_LEGAL_CONFIG.supportPhoneDisplay}
            </a>
            . You also have the right to complain to the UK supervisory
            authority, the{" "}
            <strong>Information Commissioner&rsquo;s Office (ICO)</strong>, at{" "}
            <span className="font-medium text-[#1A1816]">ico.org.uk</span>.
          </p>
        </section>
      </div>
    </InfoPageShell>
  );
}
