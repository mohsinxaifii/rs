"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { login, openDemo, signup, type FormState } from "@/app/actions/auth";

export function AuthForm({ mode, demo = false }: { mode: "login" | "signup"; demo?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(mode === "login" ? login : signup, undefined);
  const [demoState, demoAction, demoPending] = useActionState<FormState, FormData>(openDemo, undefined);
  const isSignup = mode === "signup";
  const error = state?.error ?? demoState?.error;
  return (
    <div>
      <h1 className="font-display text-[21px]">{isSignup ? "Start your 14-day free trial" : "Log in"}</h1>
      <form action={action} className="mt-5 space-y-3">
        {isSignup && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="name" label="Your name" autoComplete="name" />
              <Field id="businessName" label="Business name" autoComplete="organization" />
            </div>
            <div>
              <label className="sr-only" htmlFor="currency">
                Currency you sell in
              </label>
              <select className="input h-11" id="currency" name="currency" defaultValue="AED">
                <option value="AED">I sell in AED (UAE dirham)</option>
                <option value="SAR">I sell in SAR (Saudi riyal)</option>
                <option value="USD">I sell in USD (US dollar)</option>
                <option value="EUR">I sell in EUR (Euro)</option>
                <option value="GBP">I sell in GBP (Pound sterling)</option>
              </select>
            </div>
          </>
        )}
        <Field id="email" label="Email" type="email" autoComplete="email" />
        <Field
          id="password"
          label={isSignup ? "Password, 10 characters or more" : "Password"}
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          minLength={isSignup ? 10 : undefined}
        />
        {error && (
          <p className="rounded-[10px] bg-bad-soft px-3 py-2 text-sm text-bad" role="alert">
            {error}
          </p>
        )}
        <button className="btn-primary h-11 w-full" disabled={pending || demoPending}>
          {pending ? "One moment…" : isSignup ? "Start free trial" : "Log in"}
        </button>
      </form>
      {demo && !isSignup && (
        <form action={demoAction} className="mt-2">
          <button className="btn-outline h-11 w-full" disabled={pending || demoPending}>
            <Play size={14} strokeWidth={2} />
            {demoPending ? "Opening…" : "Open the demo store"}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-[13.5px] text-muted">
        {isSignup ? "Have an account? " : "New to Sellmerge? "}
        <Link className="font-medium text-ink underline underline-offset-4" href={isSignup ? "/login" : "/signup"}>
          {isSignup ? "Log in" : "Start a free trial"}
        </Link>
      </p>
    </div>
  );
}

/** Label sits inside the field as its placeholder, and stays readable for screen readers. */
function Field({
  id,
  label,
  type = "text",
  autoComplete,
  minLength,
}: {
  id: string;
  label: string;
  type?: string;
  autoComplete?: string;
  minLength?: number;
}) {
  return (
    <div>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        className="input h-11"
        id={id}
        name={id}
        type={type}
        placeholder={label}
        autoComplete={autoComplete}
        minLength={minLength}
        required
      />
    </div>
  );
}
