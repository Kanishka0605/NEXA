import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: "Nexa",
  description: "Record -> Transcribe -> Extract -> Review for Indian healthcare and finance",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <header className="topbar sticky top-0 z-40 w-full border-b border-white/10">
          <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 md:px-8">
            <Link href="/" className="flex items-center gap-3 text-white">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-teal font-semibold text-navy">
                ↗
              </span>
              <span className="text-base font-semibold tracking-[0.18em]">NEXA</span>
            </Link>

            <nav className="flex items-center gap-3 text-sm text-white/90">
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
              <Link
                href="/login"
                className="rounded-md border border-teal bg-teal px-3 py-1.5 font-medium text-navy transition hover:bg-[#26b487]"
              >
                Login
              </Link>
            </nav>
          </div>
        </header>

        <main className="soft-grid min-h-[calc(100vh-56px)]">{children}</main>
      </body>
    </html>
  );
}
