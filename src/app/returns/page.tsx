import type { Metadata } from "next";
import Link from "next/link";

import { InfoPageShell } from "@/components/layout/info-page-shell";
import { UK_LEGAL_CONFIG } from "@/config/legal";
import { buildInfoPageMetadata } from "@/lib/seo/info-page-metadata";

export const metadata: Metadata = buildInfoPageMetadata({
  title: "Returns & Cancellations | Baileys Furniture",
  description:
    "UK 14-day right to cancel, original packaging rules, unsealed mattress hygiene exception, bespoke exclusions, and Stripe / COD refund timelines.",
  path: "/returns/",
});

export default function ReturnsPage() {
  return (
    <InfoPageShell
      eyebrow="Customer Care"
      title="Returns & Cancellations"
      lastUpdated={UK_LEGAL_CONFIG.policyLastUpdated}
      breadcrumbs={[
        { href: "/", label: "Home" },
        { label: "Returns & Cancellations" },
      ]}
    >
      <div className="space-y-8 text-sm leading-7 text-[#2C2926]/90">
        <p>
          We want you to be delighted with every piece ordered from{" "}
          <strong>{UK_LEGAL_CONFIG.legalEntityName}</strong> (trading as{" "}
          <strong>{UK_LEGAL_CONFIG.tradingName}</strong>). This policy outlines
          your UK cancellation, return, and refund rights under the Consumer
          Contracts (Information, Cancellation and Additional Charges)
          Regulations 2013 and the Consumer Rights Act 2015.
        </p>

        <section aria-labelledby="returns-right-to-cancel">
          <h2
            id="returns-right-to-cancel"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            1. 14-Day Right to Cancel (Consumer Contracts Regulations 2013)
          </h2>
          <p className="mt-3">
            For standard stocked items purchased online, you have a statutory
            right to cancel your order within <strong>14 calendar days</strong>{" "}
            starting from the day after you (or a nominated person) receive
            delivery.
          </p>
          <p className="mt-3">
            To cancel within the 14-day cooling-off window, send a clear
            written notice quoting your Order Reference and delivery postcode by
            email or message before the 14 days expire. Where dispatch has not
            yet occurred, we will stop shipment promptly.
          </p>
        </section>

        <section aria-labelledby="returns-condition">
          <h2
            id="returns-condition"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            2. Original Packaging &amp; Condition Requirements
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              Returned furniture must be unused, unsoiled, and in the same
              condition as delivered (handling limited to reasonable inspection).
            </li>
            <li>
              Items must remain disassembled/unfitted where delivered boxed or
              in sections and repackaged safely in their{" "}
              <strong>original protective packaging</strong> (or equivalent
              heavy-duty transit wrapping) to prevent damage during return
              transport.
            </li>
            <li>
              Because bulky beds, sofas, and wardrobes require a two-person
              furniture carrier, we can arrange collection on your behalf; for
              change-of-mind returns (not faulty or misdescribed), a direct
              collection charge may apply and will be confirmed before pickup.
            </li>
          </ul>
        </section>

        <section aria-labelledby="returns-exceptions">
          <h2
            id="returns-exceptions"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            3. Mattress Hygiene &amp; Bespoke Exceptions
          </h2>
          <div className="mt-3 rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2]/70 p-4 sm:p-5 space-y-2 text-xs sm:text-sm leading-6 text-[#5C5751]">
            <p>
              Under Regulation 28 of the Consumer Contracts Regulations 2013,
              the 14-day change-of-mind cancellation right does{" "}
              <strong className="text-[#1A1816]">not</strong> apply to:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-[#1A1816]">
                  Mattress &amp; Bedding Hygiene Exception:
                </strong>{" "}
                Unsealed mattresses and mattress toppers cannot be returned for
                health and hygiene reasons once the protective outer hygiene
                seal or wrap has been opened, unless the item is faulty.
              </li>
              <li>
                <strong className="text-[#1A1816]">
                  Bespoke &amp; Made-to-Order Items:
                </strong>{" "}
                Furniture crafted to your custom size, upholstery fabric,
                colour, or storage configuration once production has commenced.
              </li>
            </ul>
            <p className="pt-1">
              These exceptions never affect your statutory remedies if a
              mattress or bespoke piece arrives damaged, defective, or not as
              described.
            </p>
          </div>
        </section>

        <section aria-labelledby="returns-damaged">
          <h2
            id="returns-damaged"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            4. Damaged or Incorrect Items on Delivery
          </h2>
          <p className="mt-3">
            Please inspect your items when our drivers arrive. If anything
            arrives damaged, faulty, or incorrect:
          </p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              Note any visible transit damage with the driver and email clear
              photographs with your Order Reference to{" "}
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
              </a>{" "}
              within 48 hours where possible.
            </li>
            <li>
              Under the Consumer Rights Act 2015, we cover collection and
              redelivery costs for verified faulty, damaged, or incorrect goods
              and arrange a prompt repair, replacement, or full refund.
            </li>
          </ul>
        </section>

        <section aria-labelledby="returns-how-to-request">
          <h2
            id="returns-how-to-request"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            5. How to Request a Return
          </h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>
              Look up your Order Reference on{" "}
              <Link
                href="/track-order/"
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                Track Your Order
              </Link>{" "}
              (or inside{" "}
              <Link
                href="/account/orders/"
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                My Orders
              </Link>
              ).
            </li>
            <li>
              Contact our UK customer care team by emailing{" "}
              <a
                href={`mailto:${UK_LEGAL_CONFIG.supportEmail}`}
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                {UK_LEGAL_CONFIG.supportEmail}
              </a>
              , calling{" "}
              <a
                href={UK_LEGAL_CONFIG.supportPhoneHref}
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                {UK_LEGAL_CONFIG.supportPhoneDisplay}
              </a>
              , or messaging us on{" "}
              <a
                href={UK_LEGAL_CONFIG.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
              >
                WhatsApp ({UK_LEGAL_CONFIG.supportPhoneDisplay})
              </a>{" "}
              with your Order Reference and postcode.
            </li>
            <li>
              Our team ({UK_LEGAL_CONFIG.serviceHours}) will confirm return
              eligibility and arrange collection or pre-dispatch cancellation.
            </li>
          </ol>
        </section>

        <section aria-labelledby="returns-refunds">
          <h2
            id="returns-refunds"
            className="font-serif text-lg sm:text-xl font-bold text-[#1A1816]"
          >
            6. Refund Timelines (Stripe Card &amp; COD Bank Refunds)
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>
              <strong>Processing Time:</strong> Refunds are processed within{" "}
              <strong>14 calendar days</strong> of receiving returned goods back
              at our warehouse (or confirming a pre-dispatch cancellation).
            </li>
            <li>
              <strong>Card Orders (Stripe):</strong> Refunds are returned
              automatically via Stripe to the original card used at checkout and
              typically appear within 3&ndash;5 bank working days once issued.
            </li>
            <li>
              <strong>Cash on Delivery (COD) Orders:</strong> Where a COD order
              is cancelled prior to arrival, no cash has been collected. Once a
              paid COD order is returned in accordance with this policy, refunds
              are transferred via UK bank transfer (Faster Payments) once bank
              account details and item return are verified.
            </li>
          </ul>
        </section>
      </div>
    </InfoPageShell>
  );
}
