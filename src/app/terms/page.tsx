import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/layout/info-page-shell";
import { hasConfirmedCompanyNumber, UK_LEGAL_CONFIG } from "@/config/legal";
import { buildInfoPageMetadata } from "@/lib/seo/info-page-metadata";

export const metadata: Metadata = buildInfoPageMetadata({
  title: "Terms & Conditions | Baileys Furniture",
  description:
    "UK Terms & Conditions for Baileys Furniture Ltd (Company No. 13690145): online orders, Stripe & Cash on Delivery, UK delivery windows, and 2-year pocket sprung mattress warranty.",
  path: "/terms/",
});

export default function TermsPage() {
  const showCompanyNumber = hasConfirmedCompanyNumber(
    UK_LEGAL_CONFIG.companyNumber,
  );

  return (
    <InfoPageShell
      eyebrow="Legal & Compliance"
      title="Terms & Conditions"
      lastUpdated={UK_LEGAL_CONFIG.policyLastUpdated}
      breadcrumbs={[
        { href: "/", label: "Home" },
        { label: "Terms & Conditions" },
      ]}
    >
      <div className="space-y-8 text-sm leading-7 text-[#2C2926]/90">
        <p>
          These Terms &amp; Conditions govern all orders placed online with{" "}
          <strong>{UK_LEGAL_CONFIG.legalEntityName}</strong>, trading as{" "}
          <strong>{UK_LEGAL_CONFIG.tradingName}</strong>, via{" "}
          <span className="font-medium text-[#1A1816]">
            baileysfurniture.co.uk
          </span>
          . Nothing in these terms limits your statutory consumer rights under
          the Consumer Rights Act 2015 or the Consumer Contracts Regulations
          2013.
        </p>

        <section aria-labelledby="terms-about">
          <h2
            id="terms-about"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            1. About Us
          </h2>
          <p className="mt-3">
            This storefront is operated by{" "}
            <strong>{UK_LEGAL_CONFIG.legalEntityName}</strong> (trading as{" "}
            <strong>{UK_LEGAL_CONFIG.tradingName}</strong>)
            {showCompanyNumber
              ? `, registered in England and Wales under Company No. ${UK_LEGAL_CONFIG.companyNumber}`
              : ""}
            {UK_LEGAL_CONFIG.vatNumber
              ? `, VAT No. ${UK_LEGAL_CONFIG.vatNumber}`
              : ""}
            , with trading address at {UK_LEGAL_CONFIG.registeredAddress}. You
            can reach our customer care team on{" "}
            <a
              href={UK_LEGAL_CONFIG.supportPhoneHref}
              className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
            >
              {UK_LEGAL_CONFIG.supportPhoneDisplay}
            </a>{" "}
            or{" "}
            <a
              href={`mailto:${UK_LEGAL_CONFIG.supportEmail}`}
              className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
            >
              {UK_LEGAL_CONFIG.supportEmail}
            </a>{" "}
            ({UK_LEGAL_CONFIG.serviceHours}).
          </p>
        </section>

        <section aria-labelledby="terms-ordering">
          <h2
            id="terms-ordering"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            2. Online Ordering &amp; Contract Formation
          </h2>
          <p className="mt-3">
            When you complete checkout on{" "}
            <span className="font-medium text-[#1A1816]">
              baileysfurniture.co.uk
            </span>
            , you receive an immediate order confirmation and Order Reference
            that you can follow anytime on{" "}
            <Link
              href="/track-order/"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              Track Your Order
            </Link>
            . Your order constitutes an offer to purchase subject to stock
            availability, postcode delivery zone validation, and payment or COD
            verification. A binding contract forms once we confirm dispatch or
            accept your order for fulfilment.
          </p>
          <p className="mt-3">
            We reserve the right to cancel or decline an order before dispatch if
            an item is unexpectedly out of stock, your UK postcode falls outside
            our serviceable delivery network, verification checks fail, or an
            obvious pricing/specification error occurs (with any pre-paid Stripe
            card charge refunded in full promptly).
          </p>
        </section>

        <section aria-labelledby="terms-pricing-payment">
          <h2
            id="terms-pricing-payment"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            3. GBP Pricing &amp; Payment (Stripe Card &amp; Cash on Delivery)
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Pounds Sterling Pricing:</strong> All prices are quoted in
              GBP (&pound;). Your basket and checkout summary itemise product
              totals, optional assembly add-ons, and postcode delivery fees before
              order submission.
            </li>
            <li>
              <strong>Online Card Payments (Stripe):</strong> Card transactions
              are processed securely in GBP via Stripe (including 3D Secure / SCA
              bank verification) at the point you place your order.
            </li>
            <li>
              <strong>Cash on Delivery (COD):</strong> Where your basket items
              and UK postcode qualify for Cash on Delivery, payment is due in
              full in cash directly to the delivery driver on arrival before
              goods are handed over.
            </li>
          </ul>
        </section>

        <section aria-labelledby="terms-delivery-access">
          <h2
            id="terms-delivery-access"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            4. UK Delivery Windows, Arrival Calls &amp; Property Access
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Delivery Charges:</strong> Delivery charges start from{" "}
              <strong>&pound;10</strong> depending on your UK delivery zone,
              calculated automatically when you enter your postcode in the
              Basket or Checkout.
            </li>
            <li>
              <strong>Delivery Window &amp; ETA Updates:</strong> Standard UK
              deliveries operate within a{" "}
              <strong>1:00 PM &ndash; 11:00 PM</strong> delivery window. On the
              day of delivery, you receive a{" "}
              <strong>1-hour same-day ETA window</strong> together with a{" "}
              <strong>30-minute driver arrival call</strong> prior to arrival.
            </li>
          </ul>
          <div className="mt-4 rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2]/70 p-4 sm:p-5">
            <p className="font-semibold text-[#1A1816]">
              Customer Doorway &amp; Stairwell Access Checks:
            </p>
            <p className="mt-1 text-xs sm:text-sm leading-6 text-[#5C5751]">
              Before ordering, you are responsible for measuring all external
              gateways, front doors, hallways, stairwells, ceiling heights, and
              lifts against product dimensions — and recording floor level or
              lift access notes during checkout. If safe internal delivery is
              not possible due to tight turns or unmeasured access, our team may
              deliver to a safe ground-floor threshold or arrange a chargeable
              redelivery/return.
            </p>
          </div>
        </section>

        <section aria-labelledby="terms-cancellations-returns">
          <h2
            id="terms-cancellations-returns"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            5. Cancellations &amp; Returns
          </h2>
          <p className="mt-3">
            Full rules covering your 14-day statutory right to cancel, original
            packaging requirements, mattress hygiene exceptions, and refund
            timelines are set out in our{" "}
            <Link
              href="/returns/"
              className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
            >
              Returns, Cancellations &amp; Refunds Policy
            </Link>
            .
          </p>
        </section>

        <section aria-labelledby="terms-warranty">
          <h2
            id="terms-warranty"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            6. 2-Year Pocket Sprung Mattress Warranty &amp; Consumer Rights Act 2015
          </h2>
          <p className="mt-3">
            Eligible <strong>pocket sprung mattresses</strong> include a{" "}
            <strong>2-year manufacturing warranty</strong> covering verified
            spring-unit or structural manufacturing defects under normal domestic
            use (excluding fair wear and tear, accidental damage, staining, or
            improper base support).
          </p>
          <p className="mt-3">
            In addition, under the <strong>Consumer Rights Act 2015</strong>,
            all goods must be of satisfactory quality, fit for purpose, and as
            described. Your statutory rights (including the 30-day short-term
            right to reject faulty goods and repair/replacement remedies) apply in
            full alongside our warranty. Minor tolerances of &plusmn;2&ndash;3cm
            and natural fabric/timber grain variations are inherent to
            handcrafted furniture.
          </p>
        </section>

        <section aria-labelledby="terms-liability">
          <h2
            id="terms-liability"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            7. Liability &amp; Events Outside Our Control
          </h2>
          <p className="mt-3">
            Nothing in these terms limits or excludes our liability for death or
            personal injury caused by our negligence, for fraud or fraudulent
            misrepresentation, or for any statutory consumer protection that
            cannot be excluded under UK law. Goods are supplied for domestic
            residential use only.
          </p>
        </section>

        <section aria-labelledby="terms-law">
          <h2
            id="terms-law"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            8. Governing Law
          </h2>
          <p className="mt-3">
            These Terms &amp; Conditions are governed by the laws of{" "}
            <strong>{UK_LEGAL_CONFIG.governingLaw}</strong>, and disputes are
            subject to the {UK_LEGAL_CONFIG.jurisdictionCourts} (without
            affecting mandatory consumer protections applicable in your part of
            the UK).
          </p>
        </section>
      </div>
    </InfoPageShell>
  );
}
