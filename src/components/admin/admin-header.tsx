import Link from "next/link";
import { AdminSessionButton } from "@/components/admin/admin-session-button";

type AdminHeaderProps = Readonly<{
  activeTab: "orders" | "delivery-zones" | "catalogue";
}>;

export function AdminHeader({ activeTab }: AdminHeaderProps) {
  return (
    <header className="mb-8 border-b border-stone-200 bg-white shadow-xs">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/admin/orders/"
              className="text-lg font-bold tracking-tight text-neutral-950 hover:text-neutral-800"
            >
              Baileys Furniture
              <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-amber-900">
                Admin
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="hidden text-xs font-medium text-neutral-500 hover:text-neutral-900 sm:inline-block"
            >
              View Storefront ↗
            </Link>
            <AdminSessionButton />
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Admin Navigation" className="mt-4 flex gap-2">
          <Link
            href="/admin/orders/"
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "orders"
                ? "bg-neutral-950 text-white shadow-xs"
                : "text-neutral-600 hover:bg-stone-100 hover:text-neutral-900"
            }`}
          >
            Orders
          </Link>
          <Link
            href="/admin/catalogue/"
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "catalogue"
                ? "bg-neutral-950 text-white shadow-xs"
                : "text-neutral-600 hover:bg-stone-100 hover:text-neutral-900"
            }`}
          >
            Catalogue
          </Link>
          <Link
            href="/admin/delivery-zones/"
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "delivery-zones"
                ? "bg-neutral-950 text-white shadow-xs"
                : "text-neutral-600 hover:bg-stone-100 hover:text-neutral-900"
            }`}
          >
            Delivery Zones
          </Link>
        </nav>
      </div>
    </header>
  );
}
