import type { Metadata } from "next";

import { AppShell } from "@/components/AppShell";
import { AuthSessionProvider } from "@/components/AuthSessionProvider";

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
        <AuthSessionProvider>
          <AppShell>{children}</AppShell>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
