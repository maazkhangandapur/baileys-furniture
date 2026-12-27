import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { InfoPageShell } from "@/components/layout/info-page-shell";
import { UK_LEGAL_CONFIG } from "@/config/legal";
import { buildInfoPageMetadata } from "@/lib/seo/info-page-metadata";
import { buildFaqPageJsonLd, serializeJsonLd } from "@/lib/seo/json-ld";

export const metadata: Metadata = buildInfoPageMetadata({
  title: "Frequently Asked Questions | Baileys Furniture",
  description:
    "Answers on UK furniture delivery from £10, 1:00 PM – 11:00 PM delivery windows, Stripe card & COD payments, UK bed dimensions, warranties, and returns.",
  path: "/faq/",
});

type FaqItem = Readonly<{
  question: string;
  schemaAnswer: string;
  renderAnswer: () => ReactNode;
}>;

type FaqGroup = Readonly<{
  id: string;
  title: string;
  items: readonly FaqItem[];
}>;

const FAQ_GROUPS: readonly FaqGroup[] = [
  {
    id: "delivery-arrival-times",
    title: "Delivery & Arrival Times",
    items: [
      {
        question: "How much does UK delivery cost and how is it calculated?",
        schemaAnswer:
          "UK delivery charges start from £10 depending on your postcode zone. Enter your postcode in the Basket or Checkout to see the exact delivery fee before placing your order.",
        renderAnswer: () => (
          <>
            UK delivery charges start from <strong>&pound;10</strong>{" "}
            depending on your delivery zone. Simply enter your UK postcode in
            your{" "}
            <Link
              href="/basket/"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              Basket
            </Link>{" "}
            or at{" "}
            <Link
              href="/checkout/"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              Checkout
            </Link>{" "}
            to calculate your exact delivery fee before ordering.
          </>
        ),
      },
      {
        question: "What are your delivery hours, ETA updates, and arrival calls?",
        schemaAnswer:
          "Deliveries take place within our 1:00 PM to 11:00 PM window. On delivery day, you receive a 1-hour same-day ETA window plus a 30-minute driver arrival call prior to arrival.",
        renderAnswer: () => (
          <>
            Deliveries run within our{" "}
            <strong>1:00 PM &ndash; 11:00 PM</strong> delivery window. On the
            day of delivery, we provide a{" "}
            <strong>1-hour same-day ETA window</strong> and our driver gives you
            a <strong>30-minute arrival call</strong> before reaching your
            address.
          </>
        ),
      },
      {
        question: "Do I need to check doorways, hallways, and room access before delivery?",
        schemaAnswer:
          "Yes. Please measure your external doors, hallways, stairwells, ceiling heights, and lifts before ordering, and add floor or lift details at checkout so our delivery team can plan safe access.",
        renderAnswer: () => (
          <>
            Yes &mdash; please check external doors, hallways, stairwell turns,
            ceiling clearances, and lifts against product measurements before
            ordering. You can also note your floor number and lift access during
            checkout so our drivers arrive prepared.
          </>
        ),
      },
    ],
  },
  {
    id: "ordering-payments-cod",
    title: "Ordering, Payments & Cash on Delivery",
    items: [
      {
        question: "How do I place an order and which payment methods are accepted?",
        schemaAnswer:
          "You can order online via baileysfurniture.co.uk checkout using Visa/Mastercard card payments processed securely by Stripe (with 3D Secure), or Cash on Delivery (COD) on eligible products and UK postcodes.",
        renderAnswer: () => (
          <>
            Order directly through our{" "}
            <Link
              href="/checkout/"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              online checkout
            </Link>{" "}
            using Visa or Mastercard securely via Stripe (with 3D Secure), or{" "}
            <strong>Cash on Delivery (COD)</strong> on eligible items and UK
            postcodes.
          </>
        ),
      },
      {
        question: "How can I track my order or get WhatsApp & phone advice?",
        schemaAnswer:
          "Track live progress anytime at /track-order/ using your Order Reference and postcode. For product sizing or fabric advice, message us on WhatsApp or call +44 20 8129 4725.",
        renderAnswer: () => (
          <>
            Check your order progress anytime on{" "}
            <Link
              href="/track-order/"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              Track Your Order
            </Link>{" "}
            using your Order Reference and postcode. For quick product advice,
            message us on{" "}
            <a
              href={UK_LEGAL_CONFIG.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              WhatsApp
            </a>{" "}
            or call{" "}
            <a
              href={UK_LEGAL_CONFIG.supportPhoneHref}
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              {UK_LEGAL_CONFIG.supportPhoneDisplay}
            </a>
            .
          </>
        ),
      },
    ],
  },
  {
    id: "bed-sizes-assembly-warranties",
    title: "Bed Sizes, Assembly & Warranties",
    items: [
      {
        question: "What are the standard UK bed and mattress dimensions?",
        schemaAnswer:
          "Standard UK bed sizes are Single (3ft x 6ft3), Small Double (4ft x 6ft3), Double (4ft6 x 6ft3), and King (5ft x 6ft6).",
        renderAnswer: () => (
          <>
            Our standard UK bed &amp; mattress dimensions follow UK sizing:{" "}
            <strong>Single</strong> (3ft &times; 6ft3),{" "}
            <strong>Small Double</strong> (4ft &times; 6ft3),{" "}
            <strong>Double</strong> (4ft6 &times; 6ft3), and{" "}
            <strong>King</strong> (5ft &times; 6ft6). Product-specific external
            frame dimensions are also shown on each product page.
          </>
        ),
      },
      {
        question: "Do divan bed bases require assembly?",
        schemaAnswer:
          "Divan bases arrive ready to use with no complex assembly required (simply link the base halves and attach gliders/headboard bolts if applicable). Optional assembly add-ons are available for bed frames and wardrobes.",
        renderAnswer: () => (
          <>
            Our divan bases arrive{" "}
            <strong>ready to use with no assembly required</strong> &mdash;
            simply clip the base sections together if split and fit your
            headboard struts or gliders. Optional assembly add-ons are available
            on bed frames and wardrobes at configuration.
          </>
        ),
      },
      {
        question: "What warranty covers pocket sprung mattresses?",
        schemaAnswer:
          "Eligible pocket sprung mattresses include a 2-year manufacturing warranty covering verified spring-unit or structural defects under normal domestic use, alongside your Consumer Rights Act 2015 protections.",
        renderAnswer: () => (
          <>
            Eligible pocket sprung mattresses carry a{" "}
            <strong>2-year manufacturing warranty</strong> against verified
            spring-unit or structural defects under normal domestic use,
            alongside your statutory rights under the Consumer Rights Act 2015.
          </>
        ),
      },
    ],
  },
  {
    id: "returns-cancellations",
    title: "Returns & Cancellations",
    items: [
      {
        question: "How does your 14-day cooling-off period work?",
        schemaAnswer:
          "Under the Consumer Contracts Regulations 2013, you can cancel standard stocked items within 14 calendar days after delivery provided items remain unused and in original protective packaging. Bespoke items and unsealed mattresses are excluded unless faulty.",
        renderAnswer: () => (
          <>
            Standard stocked items qualify for a{" "}
            <strong>14-day cooling-off period</strong> after delivery provided
            goods remain unused and safely wrapped in original packaging. See our{" "}
            <Link
              href="/returns/"
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              Returns &amp; Cancellations Policy
            </Link>{" "}
            for full details and exceptions.
          </>
        ),
      },
      {
        question: "Can I return a mattress after opening it, or report transit damage?",
        schemaAnswer:
          "For hygiene reasons, unsealed mattresses cannot be returned for change of mind once the protective hygiene wrap has been opened. If any item arrives damaged in transit, report it promptly via email or +44 20 8129 4725 for a free repair, replacement, or refund.",
        renderAnswer: () => (
          <>
            For hygiene protection,{" "}
            <strong>unopened protective packaging</strong> is required for
            mattress change-of-mind returns &mdash; once unsealed, mattresses
            cannot be returned unless faulty. If an item arrives damaged in
            transit, email{" "}
            <a
              href={`mailto:${UK_LEGAL_CONFIG.supportEmail}`}
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              {UK_LEGAL_CONFIG.supportEmail}
            </a>{" "}
            or call{" "}
            <a
              href={UK_LEGAL_CONFIG.supportPhoneHref}
              className="font-medium text-[#724B2A] underline underline-offset-4"
            >
              {UK_LEGAL_CONFIG.supportPhoneDisplay}
            </a>{" "}
            with photos so we can arrange a repair, replacement, or refund at no
            cost to you.
          </>
        ),
      },
    ],
  },
];

export default function FAQPage() {
  const faqSchema = buildFaqPageJsonLd(
    FAQ_GROUPS.flatMap((group) =>
      group.items.map((item) => ({
        question: item.question,
        answer: item.schemaAnswer,
      })),
    ),
  );

  return (
    <InfoPageShell
      eyebrow="Help & Support"
      title="Frequently Asked Questions"
      lastUpdated={UK_LEGAL_CONFIG.policyLastUpdated}
      breadcrumbs={[
        { href: "/", label: "Home" },
        { label: "Frequently Asked Questions" },
      ]}
    >
      {faqSchema ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(faqSchema),
          }}
        />
      ) : null}

      <div className="space-y-10 text-sm leading-7 text-[#2C2926]/90">
        <p>
          Answers covering UK delivery from &pound;10, arrival time windows,
          online Card &amp; Cash on Delivery checkout, UK bed dimensions,
          warranties, and returns. Need help right away? Call{" "}
          <a
            href={UK_LEGAL_CONFIG.supportPhoneHref}
            className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
          >
            {UK_LEGAL_CONFIG.supportPhoneDisplay}
          </a>
          , message us on{" "}
          <a
            href={UK_LEGAL_CONFIG.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
          >
            WhatsApp
          </a>
          , or visit{" "}
          <Link
            href="/track-order/"
            className="font-semibold text-[#724B2A] underline underline-offset-4 hover:text-[#1A1816]"
          >
            Track Order
          </Link>
          .
        </p>

        {FAQ_GROUPS.map((group) => (
          <section key={group.id} aria-labelledby={`faq-group-${group.id}`}>
            <h2
              id={`faq-group-${group.id}`}
              className="font-serif text-xl font-bold text-[#1A1816]"
            >
              {group.title}
            </h2>
            <div className="mt-4 divide-y divide-[#EAE3D6] rounded-2xl border border-[#EAE3D6] bg-[#FAF7F2]/40">
              {group.items.map((item) => (
                <details key={item.question} className="group p-4 sm:p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-serif text-sm sm:text-base font-semibold text-[#1A1816] [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-lg font-normal text-[#8C5E35] transition-transform duration-200 group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-xs sm:text-sm leading-6 text-[#5C5751]">
                    {item.renderAnswer()}
                  </p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </InfoPageShell>
  );
}
