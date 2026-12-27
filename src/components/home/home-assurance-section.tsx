import Link from "next/link";

import { Container } from "@/components/ui/container";
import { UK_LEGAL_CONFIG } from "@/config/legal";

export function HomeAssuranceSection() {
  return (
    <section
      aria-labelledby="home-assurance-heading"
      className="border-t border-[#C8A45D]/40 bg-[#192721] py-14 text-[#FAF7F2] sm:py-18 lg:py-20"
    >
      <Container>
        <div className="flex flex-col gap-3 border-b border-[#C8A45D]/25 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4AF63]">
              The Baileys Standard
            </p>
            <h2
              id="home-assurance-heading"
              className="mt-2 font-serif text-3xl font-semibold tracking-tight text-white sm:text-4xl"
            >
              Built for UK Homes
            </h2>
          </div>
          <p className="max-w-md text-xs sm:text-sm leading-relaxed text-[#DCD6CA]">
            Clear UK delivery windows, flexible payment options, and dedicated
            customer support from basket to bedroom.
          </p>
        </div>

        <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Pillar 1: UK Delivery from £10 */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#C8A45D]/25 bg-[#21332B] p-6 shadow-sm transition-colors hover:border-[#C8A45D]/50">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF63]">
                01 · Nationwide Dispatch
              </p>
              <h3 className="mt-2 font-serif text-xl font-semibold text-white">
                UK Delivery from £10
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-[#DCD6CA]">
                Delivered within{" "}
                <strong className="font-semibold text-white">
                  1:00 PM – 11:00 PM
                </strong>{" "}
                with a{" "}
                <strong className="font-semibold text-white">
                  1-hour same-day ETA
                </strong>{" "}
                and{" "}
                <strong className="font-semibold text-white">
                  30-minute driver arrival call
                </strong>
                .
              </p>
            </div>
            <div className="mt-5 border-t border-[#C8A45D]/20 pt-3.5">
              <Link
                href="/terms/"
                className="text-xs font-semibold text-[#D4AF63] transition-colors hover:text-white hover:underline"
              >
                Delivery Terms →
              </Link>
            </div>
          </div>

          {/* Pillar 2: Cash on Delivery & Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#C8A45D]/25 bg-[#21332B] p-6 shadow-sm transition-colors hover:border-[#C8A45D]/50">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF63]">
                02 · Flexible Checkout
              </p>
              <h3 className="mt-2 font-serif text-xl font-semibold text-white">
                Cash on Delivery &amp; Card
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-[#DCD6CA]">
                Pay securely online with Visa or Mastercard via{" "}
                <strong className="font-semibold text-white">Stripe</strong>{" "}
                (3D Secure), or pay in cash on arrival across eligible ranges
                and postcodes.
              </p>
            </div>
            <div className="mt-5 border-t border-[#C8A45D]/20 pt-3.5">
              <Link
                href="/faq/"
                className="text-xs font-semibold text-[#D4AF63] transition-colors hover:text-white hover:underline"
              >
                Payment FAQs →
              </Link>
            </div>
          </div>

          {/* Pillar 3: 2-Year Mattress Warranty */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#C8A45D]/25 bg-[#21332B] p-6 shadow-sm transition-colors hover:border-[#C8A45D]/50">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF63]">
                03 · Craftsmanship Cover
              </p>
              <h3 className="mt-2 font-serif text-xl font-semibold text-white">
                2-Year Mattress Warranty
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-[#DCD6CA]">
                <strong className="font-semibold text-white">
                  Pocket sprung
                </strong>{" "}
                mattresses carry a 2-year warranty, and divan bases arrive ready
                to use with minimal setup.
              </p>
            </div>
            <div className="mt-5 border-t border-[#C8A45D]/20 pt-3.5">
              <Link
                href="/mattresses/"
                className="text-xs font-semibold text-[#D4AF63] transition-colors hover:text-white hover:underline"
              >
                Explore Mattresses →
              </Link>
            </div>
          </div>

          {/* Pillar 4: Track & Support */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#C8A45D]/25 bg-[#21332B] p-6 shadow-sm transition-colors hover:border-[#C8A45D]/50">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF63]">
                04 · UK Care &amp; Returns
              </p>
              <h3 className="mt-2 font-serif text-xl font-semibold text-white">
                Track &amp; Support
              </h3>
              <p className="mt-2.5 text-xs leading-relaxed text-[#DCD6CA]">
                Follow dispatch anytime online, review our 14-day UK returns
                policy, or call{" "}
                <a
                  href={UK_LEGAL_CONFIG.supportPhoneHref}
                  className="font-semibold text-white underline underline-offset-2 hover:text-[#D4AF63]"
                >
                  {UK_LEGAL_CONFIG.supportPhoneDisplay}
                </a>
                .
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#C8A45D]/20 pt-3.5 text-xs font-semibold">
              <Link
                href="/track-order/"
                className="text-[#D4AF63] transition-colors hover:text-white hover:underline"
              >
                Track Order →
              </Link>
              <Link
                href="/returns/"
                className="text-[#DCD6CA] transition-colors hover:text-white hover:underline"
              >
                Returns
              </Link>
              <Link
                href="/faq/"
                className="text-[#DCD6CA] transition-colors hover:text-white hover:underline"
              >
                FAQs
              </Link>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
