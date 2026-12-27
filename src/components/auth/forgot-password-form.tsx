"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

import { createClient } from "@/lib/supabase/client";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please provide your email address.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const supabase = createClient();
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/callback/?next=/reset-password/`
          : undefined;

      const { error: resetError } =
        await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo,
        });

      if (resetError) {
        setError(
          resetError.message ||
            "Unable to request password recovery. Please try again.",
        );
        setPending(false);
        return;
      }

      setSubmitted(true);
      setPending(false);
    } catch {
      setError(
        "Unable to connect to the authentication service. Please check your connection and try again.",
      );
      setPending(false);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-5 text-center py-2">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5EFE6] text-[#8C5E35] border border-[#EAE3D6]">
          <svg
            className="h-7 w-7"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
        </div>

        <div>
          <h2 className="font-serif text-xl font-bold text-[#1A1816]">
            Check Your Email
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#2C2926]/75">
            If an account exists, a recovery link has been sent to{" "}
            <strong className="text-[#1A1816]">{email}</strong>.
          </p>
        </div>

        <div className="pt-3">
          <Link
            href="/login/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#8C5E35] px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#724B29]"
          >
            Return to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-xs font-medium leading-relaxed text-red-800"
        >
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="forgot-email"
          className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
        >
          Email address
        </label>
        <input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="e.g. name@example.co.uk"
          className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#8C5E35] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#724B29] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Sending recovery link…" : "Send Recovery Link"}
      </button>

      <div className="pt-2 text-center">
        <Link
          href="/login/"
          className="text-xs font-medium text-[#2C2926]/70 transition hover:text-[#8C5E35] hover:underline"
        >
          ← Back to Sign In
        </Link>
      </div>
    </form>
  );
}
