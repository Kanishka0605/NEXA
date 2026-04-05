"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ProfileMenu } from "@/components/ProfileMenu";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();

  const authOnlyPage =
    pathname === "/login" ||
    pathname === "/setup-profile" ||
    pathname.startsWith("/setup-profile/");

  if (authOnlyPage) {
    return <main className="min-h-screen bg-page">{children}</main>;
  }

  return (
    <>
      <header className="topbar sticky top-0 z-40 w-full border-b border-white/10">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 md:px-8">
          <Link href="/" className="flex items-center gap-3 text-white">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-teal font-semibold text-navy">
              ↗
            </span>
            <span className="text-base font-semibold tracking-[0.18em]">NEXA</span>
          </Link>

          <div className="flex items-center gap-3 text-sm text-white/90">
            <Link
              href="/"
              className="rounded-md border border-white/20 px-3 py-1.5 transition hover:border-white/40 hover:bg-white/10"
            >
              Console
            </Link>
            <Link
              href="/history"
              className="rounded-md border border-white/20 px-3 py-1.5 transition hover:border-white/40 hover:bg-white/10"
            >
              History
            </Link>
            <Link
              href="/conversations"
              className="rounded-md border border-white/20 px-3 py-1.5 transition hover:border-white/40 hover:bg-white/10"
            >
              Conversations
            </Link>
            <ProfileMenu />
          </div>
        </div>
      </header>

      <main className="soft-grid min-h-[calc(100vh-56px)]">{children}</main>
    </>
  );
}
