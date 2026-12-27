import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In | Baileys Furniture",
  description:
    "Sign in to your Baileys Furniture account to review orders, manage deliveries, and update your personal details.",
};

export default function LoginPage() {
  return (
    <AuthPageShell
      title="Welcome Back"
      description="Sign in to manage your orders, delivery details, and account preferences."
      footer={
        <>
          <p className="text-sm text-[#3D3832]">
            Don&apos;t have an account?{" "}
            <Link
              href="/register/"
              className="font-semibold text-[#192721] underline underline-offset-4 transition hover:text-[#9A7B3E]"
            >
              Create an account
            </Link>
          </p>
          <div className="mt-4">
            <Link
              href="/track-order/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C5751] transition hover:text-[#192721]"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2"
                />
              </svg>
              <span>Track an order as a guest</span>
            </Link>
          </div>
        </>
      }
    >
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-2xl bg-[#EFEAE0]" />
        }
      >
        <LoginForm />
      </Suspense>
    </AuthPageShell>
  );
}
