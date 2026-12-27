"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

export function AdminLoginForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setPending(true);
    setError(null);
    const { error: signInError } = await createClient().auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      setError("Sign-in failed. Check the credentials and try again.");
      setPending(false);
      return;
    }
    router.replace("/admin/orders/");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="mt-7 space-y-5">
      <div>
        <label htmlFor="admin-email" className="text-sm font-semibold text-neutral-800">
          Owner email
        </label>
        <input
          id="admin-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="checkout-input mt-2"
        />
      </div>
      <div>
        <label htmlFor="admin-password" className="text-sm font-semibold text-neutral-800">
          Password
        </label>
        <input
          id="admin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="checkout-input mt-2"
        />
      </div>
      {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 w-full rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white disabled:bg-neutral-400"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-xs leading-5 text-neutral-500">
        Authentication alone does not grant access. The account must also be explicitly listed as a delivery-zone owner in Supabase.
      </p>
    </form>
  );
}
