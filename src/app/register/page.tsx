import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create an Account | Baileys Furniture",
  description:
    "Join Baileys Furniture to seamlessly track orders, save delivery details, and experience British crafted luxury.",
};

export default function RegisterPage() {
  return (
    <AuthPageShell
      title="Create an Account"
      description="Save your delivery preferences, track bespoke builds, and enjoy personalized assistance."
      maxWidth="lg"
      footer={
        <p className="text-sm text-[#3D3832]">
          Already have an account?{" "}
          <Link
            href="/login/"
            className="font-semibold text-[#192721] underline underline-offset-4 transition hover:text-[#9A7B3E]"
          >
            Sign in here
          </Link>
        </p>
      }
    >
      <Suspense
        fallback={
          <div className="h-96 animate-pulse rounded-2xl bg-[#EFEAE0]" />
        }
      >
        <RegisterForm />
      </Suspense>
    </AuthPageShell>
  );
}
