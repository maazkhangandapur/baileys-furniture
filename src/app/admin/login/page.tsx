import type { Metadata } from "next";
import Link from "next/link";

import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Owner Sign In | Baileys Furniture",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <main className="bg-[#faf9f6] py-12 sm:py-20">
      <Container>
        <div className="mx-auto max-w-md rounded-3xl border border-stone-200 bg-white p-6 sm:p-8">
          <p className="text-xs font-semibold tracking-[0.18em] text-amber-800 uppercase">Owner administration</p>
          <h1 className="mt-2 text-3xl font-semibold text-neutral-950">Sign in</h1>
          <p className="mt-3 text-sm leading-6 text-neutral-600">Use an existing Supabase Auth owner account. Account registration is not available here.</p>
          <AdminLoginForm />
          <Link href="/" className="mt-5 inline-block text-sm font-semibold text-neutral-700 underline underline-offset-4">Return to storefront</Link>
        </div>
      </Container>
    </main>
  );
}
