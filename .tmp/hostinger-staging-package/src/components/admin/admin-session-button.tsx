"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function AdminSessionButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await createClient().auth.signOut();
        router.replace("/admin/login/");
        router.refresh();
      }}
      className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm font-semibold text-neutral-700 disabled:text-neutral-400"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
