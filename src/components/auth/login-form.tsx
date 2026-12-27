"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { normalizeSafeRedirectPath } from "@/lib/auth/redirect";
import { createClient } from "@/lib/supabase/client";

export function LoginForm() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const urlError = searchParams.get("error");
  const resetSuccess = searchParams.get("reset") === "success";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(
    urlError === "auth_callback_failed"
      ? "Authentication confirmation link was invalid or expired. Please sign in again."
      : null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Please provide both your email address and password.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (signInError) {
        const rawMessage = signInError.message || "";
        const lowerMessage = rawMessage.toLowerCase();

        if (lowerMessage.includes("invalid login credentials")) {
          setError(
            "The email or password you entered is incorrect. Please try again.",
          );
        } else if (lowerMessage.includes("email not confirmed")) {
          setError(
            "Please check your inbox to verify your email address before logging in.",
          );
        } else {
          setError(
            rawMessage ||
              "Unable to sign in. Please check your credentials and try again.",
          );
        }
        setPending(false);
        return;
      }

      const destination = normalizeSafeRedirectPath(nextParam);

      // Hard redirect ensures @supabase/ssr session cookies are sent in HTTP headers to RSC
      window.location.assign(destination);
    } catch {
      setError(
        "Unable to connect to the authentication service. Please check your connection and try again.",
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {resetSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50/90 p-3.5 text-xs font-medium leading-relaxed text-emerald-900"
        >
          Your password has been reset successfully. Please sign in with your new password.
        </div>
      )}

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
          htmlFor="login-email"
          className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
        >
          Email address
        </label>
        <input
          id="login-email"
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

      <div>
        <div className="flex items-center justify-between">
          <label
            htmlFor="login-password"
            className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
          >
            Password
          </label>
          <Link
            href="/forgot-password/"
            className="text-sm text-[#8C5E35] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••••••"
          className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#8C5E35] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#724B29] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign In"}
      </button>
    </form>
  );
}
