"use client";

import { RouteError } from "@/components/catalogue/route-error";

export default function Error({ retry }: { retry: () => void }) {
  return <RouteError retry={retry} />;
}
