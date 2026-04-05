"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);

  const callbackUrl =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("callbackUrl") || "/"
      : "/";

  const targetLabel = callbackUrl === "/" ? "dashboard" : callbackUrl;

  const handleSignIn = async () => {
    setLoading(true);
    await signIn("google", { callbackUrl });
    setLoading(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-page px-4 py-6">
      <section className="nexa-card w-full max-w-[420px] p-6">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-teal/30 bg-teal-light px-3 py-1 text-xs font-medium text-teal">
          <span className="inline-flex h-2 w-2 rounded-full bg-teal" aria-hidden="true" />
          Secure Sign-In
        </div>

        <h1 className="text-xl font-semibold text-navy">Welcome to Nexa</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sign in securely with your Google account.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          You will continue to <span className="font-medium text-slate-700">{targetLabel}</span> after login.
        </p>

        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-full border border-border bg-white px-2 py-1 text-slate-600">
            One-click Google auth
          </span>
          <span className="rounded-full border border-border bg-white px-2 py-1 text-slate-600">
            Profile setup once
          </span>
          <span className="rounded-full border border-border bg-white px-2 py-1 text-slate-600">
            Healthcare + Finance ready
          </span>
        </div>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="flex w-full items-center justify-center gap-3 rounded-[10px] border border-[#dadce0] bg-white px-4 py-2.5 text-sm font-semibold text-[#3c4043] transition hover:bg-[#f8f9fa] disabled:cursor-not-allowed disabled:opacity-70"
          >
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white">
              <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.55-5.17 3.55-8.67Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.96-1.07 7.95-2.9l-3.88-3.01c-1.08.72-2.47 1.15-4.07 1.15-3.13 0-5.79-2.11-6.74-4.95H1.25v3.11A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC04"
                  d="M5.26 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.37-2.29V6.6H1.25A12 12 0 0 0 0 12c0 1.93.46 3.76 1.25 5.4l4.01-3.11Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.77c1.76 0 3.33.61 4.57 1.8l3.43-3.43C17.96 1.08 15.24 0 12 0A12 12 0 0 0 1.25 6.6l4.01 3.11c.95-2.84 3.61-4.94 6.74-4.94Z"
                />
              </svg>
            </span>
            {loading ? "Redirecting..." : "Sign in with Google"}
          </button>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            After sign-in, complete your role and password once to unlock all features.
          </div>

          <p className="text-center text-xs text-slate-500">
            Used by healthcare and finance teams
          </p>
        </div>
      </section>
    </div>
  );
}
