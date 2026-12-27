"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanPassword = password.trim();
    if (cleanPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (cleanPassword !== confirmPassword.trim()) {
      setError("Passwords do not match. Please verify and try again.");
      return;
    }

    setPending(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: cleanPassword,
      });

      if (updateError) {
        const msg = updateError.message.toLowerCase();
        if (msg.includes("session") || msg.includes("auth") || msg.includes("expired")) {
          setError(
            "Your password reset link is invalid or has expired. Please request a new link.",
          );
        } else {
          setError(updateError.message || "Failed to update password. Please try again.");
        }
        setPending(false);
        return;
      }

      router.push("/login/?reset=success");
    } catch {
      setError(
        "Unable to connect to the authentication service. Please check your connection and try again.",
      );
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/90 p-3.5 text-xs font-medium leading-relaxed text-red-800"
        >
          <p>{error}</p>
          {error.includes("expired") || error.includes("invalid") ? (
            <Link
              href="/forgot-password/"
              className="mt-2 inline-block font-semibold text-[#8C5E35] underline underline-offset-2 hover:text-[#724B29]"
            >
              Request a new password reset link
            </Link>
          ) : null}
        </div>
      )}

      <div>
        <label
          htmlFor="reset-password"
          className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
        >
          New Password
        </label>
        <input
          id="reset-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          disabled={pending}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Min 6 characters"
          className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20 disabled:opacity-60"
        />
      </div>

      <div>
        <label
          htmlFor="reset-confirm-password"
          className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
        >
          Confirm New Password
        </label>
        <input
          id="reset-confirm-password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          disabled={pending}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter your new password"
          className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20 disabled:opacity-60"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#8C5E35] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#724B29] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving new password…" : "Save New Password"}
      </button>

      <div className="pt-2 text-center">
        <Link
          href="/login/"
          className="text-xs font-medium text-[#2C2926]/70 transition hover:text-[#8C5E35] hover:underline"
        >
          ← Cancel and return to sign in
        </Link>
      </div>
    </form>
  );
}
