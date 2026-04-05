"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

const ROLE_OPTIONS = [
  "Doctor",
  "Finance Agent",
  "Nurse",
  "Hospital Admin",
  "Other",
] as const;

export default function SetupProfilePage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [role, setRole] = useState<(typeof ROLE_OPTIONS)[number]>("Doctor");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const backendToken = session?.backendToken || "";
  const name = session?.user?.name || "";
  const email = session?.user?.email || "";

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [router, status]);

  useEffect(() => {
    const checkProfile = async () => {
      if (status !== "authenticated" || !backendToken) {
        return;
      }

      const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      try {
        const response = await fetch(`${apiUrl}/api/profile`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${backendToken}`,
          },
          cache: "no-store",
        });

        if (response.ok) {
          router.replace("/");
          return;
        }

        if (response.status !== 404) {
          setError("Unable to verify profile status. Please try again.");
        }
      } catch {
        setError("Unable to reach profile service. Please try again.");
      }
    };

    void checkProfile();
  }, [backendToken, router, status]);

  const validationMessage = useMemo(() => {
    if (!password && !confirmPassword) {
      return "";
    }
    if (password.length < 8) {
      return "Password must be at least 8 characters.";
    }
    if (password !== confirmPassword) {
      return "Passwords do not match.";
    }
    return "";
  }, [confirmPassword, password]);

  const canSubmit =
    status === "authenticated" &&
    !!backendToken &&
    !!name &&
    !!email &&
    !!role &&
    password.length >= 8 &&
    password === confirmPassword &&
    !loading;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!backendToken) {
      setError("Session is not ready yet. Please wait a moment and try again.");
      return;
    }
    if (!canSubmit) {
      return;
    }

    setLoading(true);
    setError(null);

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

    try {
      const response = await fetch(`${apiUrl}/api/profile`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${backendToken}`,
        },
        body: JSON.stringify({
          name,
          email,
          role,
          password,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { detail?: string };
        throw new Error(body.detail || "Unable to complete setup");
      }

      await response.json();
      router.replace("/");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to complete setup");
    } finally {
      setLoading(false);
    }
  };

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4 py-6">
        <p className="text-sm text-slate-500">Loading profile setup...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page px-4 py-6">
      <section className="nexa-card w-full max-w-[420px] p-6">
        <h1 className="text-xl font-semibold text-navy">Complete your profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          This setup is required only once.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-danger bg-danger-light px-3 py-2 text-sm text-danger">
            {error}
          </div>
        )}

        <form className="mt-5 space-y-3" onSubmit={handleSubmit}>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="profile-name">
              Name
            </label>
            <input
              id="profile-name"
              value={name}
              readOnly
              disabled
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="profile-email">
              Email
            </label>
            <input
              id="profile-email"
              value={email}
              readOnly
              disabled
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-600 outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="profile-role">
              Role
            </label>
            <select
              id="profile-role"
              value={role}
              onChange={(event) => setRole(event.target.value as (typeof ROLE_OPTIONS)[number])}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-teal"
            >
              {ROLE_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="profile-password">
              Password
            </label>
            <input
              id="profile-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="profile-confirm-password">
              Confirm Password
            </label>
            <input
              id="profile-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
            />
          </div>

          {validationMessage && (
            <p className="text-xs text-danger">{validationMessage}</p>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="mt-1 w-full rounded-[10px] bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A2A38] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Saving..." : "Complete Setup"}
          </button>
        </form>
      </section>
    </div>
  );
}
