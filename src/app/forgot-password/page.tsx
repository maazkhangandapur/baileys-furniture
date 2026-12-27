import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password | Baileys Furniture",
  description:
    "Reset your Baileys Furniture account password securely to manage your orders and bespoke deliveries.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthPageShell
      title="Reset Your Password"
      description="Enter your account email address and we will send you a secure link to reset your password."
      footer={
        <p className="text-sm text-[#3D3832]">
          Remember your password?{" "}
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
          <div className="h-48 animate-pulse rounded-2xl bg-[#EFEAE0]" />
        }
      >
        <ForgotPasswordForm />
      </Suspense>
    </AuthPageShell>
  );
}
