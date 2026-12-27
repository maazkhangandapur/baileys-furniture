"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

export function RegisterForm() {
  const router = useRouter();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();

    if (!cleanFirst || !cleanLast) {
      setError("Please provide your first and last name.");
      return;
    }

    if (!cleanEmail) {
      setError("Please provide a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match. Please verify and try again.");
      return;
    }

    setPending(true);

    try {
      const supabase = createClient();
      const redirectUrl = typeof window !== "undefined"
        ? `${window.location.origin}/auth/callback/`
        : undefined;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            first_name: cleanFirst,
            last_name: cleanLast,
            phone: cleanPhone || null,
          },
          emailRedirectTo: redirectUrl,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setPending(false);
        return;
      }

      // If user session is returned immediately (email confirmation disabled in Supabase)
      if (data.session) {
        router.replace("/account/");
        router.refresh();
        return;
      }

      // Otherwise, confirmation email has been dispatched
      setConfirmationSent(true);
      setPending(false);
    } catch {
      setError("An unexpected error occurred during registration. Please try again.");
      setPending(false);
    }
  }

  if (confirmationSent) {
    return (
      <div className="space-y-5 text-center py-4">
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
          <h2 className="font-serif text-2xl font-bold text-[#1A1816]">
            Confirm Your Email
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#2C2926]/75">
            We have sent an activation link to <strong className="text-[#1A1816]">{email}</strong>.
            Please click the link in your email to complete registration.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/login/"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#8C5E35] px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-[#724B29]"
          >
            Go to Sign In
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

      {/* Name row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="register-first-name"
            className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
          >
            First Name
          </label>
          <input
            id="register-first-name"
            name="firstName"
            type="text"
            autoComplete="given-name"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="e.g. Eleanor"
            className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
          />
        </div>

        <div>
          <label
            htmlFor="register-last-name"
            className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
          >
            Last Name
          </label>
          <input
            id="register-last-name"
            name="lastName"
            type="text"
            autoComplete="family-name"
            required
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="e.g. Sterling"
            className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
          />
        </div>
      </div>

      {/* Email */}
      <div>
        <label
          htmlFor="register-email"
          className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
        >
          Email address
        </label>
        <input
          id="register-email"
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

      {/* Optional Phone */}
      <div>
        <label
          htmlFor="register-phone"
          className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
        >
          Mobile Number <span className="text-[11px] font-normal text-[#2C2926]/60 lowercase">(optional, for delivery updates)</span>
        </label>
        <input
          id="register-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="e.g. 07123 456789"
          className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
        />
      </div>

      {/* Password row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="register-password"
            className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
          >
            Password
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Min 6 characters"
            className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
          />
        </div>

        <div>
          <label
            htmlFor="register-confirm-password"
            className="block text-xs font-semibold uppercase tracking-wider text-[#2C2926]"
          >
            Confirm Password
          </label>
          <input
            id="register-confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
            className="mt-1.5 min-h-12 w-full rounded-xl border border-[#DCD5C8] bg-[#FCFAF7] px-4 py-2.5 text-sm text-[#1A1816] placeholder:text-[#2C2926]/40 outline-none transition focus:border-[#8C5E35] focus:bg-white focus:ring-2 focus:ring-[#8C5E35]/20"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#8C5E35] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#724B29] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Creating account…" : "Create Account"}
      </button>
    </form>
  );
}
