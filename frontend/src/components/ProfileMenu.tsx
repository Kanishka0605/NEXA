"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";

interface ProfilePayload {
  name: string;
  email: string;
  role: string;
  created_at: string;
}

function initials(name: string): string {
  const parts = name
    .split(" ")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 2);

  if (parts.length === 0) {
    return "NX";
  }

  return parts.map((part) => part.charAt(0).toUpperCase()).join("");
}

export function ProfileMenu() {
  const { data: session, status } = useSession();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState("-");
  const rootRef = useRef<HTMLDivElement | null>(null);

  const userName = session?.user?.name || "Nexa User";
  const userEmail = session?.user?.email || "";
  const userImage = session?.user?.image || "";
  const backendToken = session?.backendToken || "";

  const userInitials = useMemo(() => initials(userName), [userName]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!rootRef.current) {
        return;
      }
      if (!rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    const loadRole = async () => {
      if (status !== "authenticated" || !backendToken) {
        setRole("-");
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

        if (!response.ok) {
          if (response.status === 404) {
            setRole("Setup pending");
            return;
          }
          setRole("-");
          return;
        }

        const payload = (await response.json()) as ProfilePayload;
        setRole(payload.role || "-");
      } catch {
        setRole("-");
      }
    };

    void loadRole();
  }, [backendToken, status]);

  if (status !== "authenticated") {
    return null;
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-white/40 bg-white/10 text-sm font-semibold text-white transition hover:bg-white/20"
        aria-label="Open profile menu"
      >
        {userImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={userImage} alt={userName} className="h-full w-full object-cover" />
        ) : (
          <span className="inline-flex h-full w-full items-center justify-center bg-teal text-navy">
            {userInitials}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-72 rounded-lg border border-border bg-white p-3 shadow-card">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-border bg-slate-100 text-xs font-semibold text-navy">
              {userImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={userImage} alt={userName} className="h-full w-full object-cover" />
              ) : (
                userInitials
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy">{userName}</p>
              <p className="truncate text-xs text-slate-500">{userEmail || "-"}</p>
            </div>
          </div>

          <div className="mt-3">
            <span className="inline-flex rounded-full bg-teal-light px-2 py-1 text-xs font-medium text-teal">
              {role}
            </span>
          </div>

          <div className="my-3 h-px bg-border" />

          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: "/login" })}
            className="w-full rounded-md border border-slate-200 px-3 py-2 text-left text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
