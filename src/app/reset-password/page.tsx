import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Set New Password | Baileys Furniture",
  description: "Set a new secure password for your Baileys Furniture account.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthPageShell
      title="Set New Password"
      description="Choose a new, secure password of at least 6 characters for your account."
      footer={
        <p className="text-sm text-[#3D3832]">
          Remember your existing password?{" "}
          <Link
            href="/login/"
            className="font-semibold text-[#192721] underline underline-offset-4 transition hover:text-[#9A7B3E]"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-2xl bg-[#EFEAE0]" />
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </AuthPageShell>
  );
}
