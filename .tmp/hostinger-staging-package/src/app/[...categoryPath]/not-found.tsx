import type { Metadata } from "next";

import { CatalogueNotFound } from "@/components/catalogue/route-feedback";

export const metadata: Metadata = {
  title: "Category not found",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return <CatalogueNotFound resource="Category" />;
}
