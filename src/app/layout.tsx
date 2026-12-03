import type { Metadata, Viewport } from "next";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource-variable/inter";
import "./globals.css";
import { env } from "@/lib/env";

// Every page reads live catalogue, CMS and session data from Postgres, so render
// on request. This also lets `next build` run without a database connection.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(env.appUrl),
  title: {
    default: "lembavelle. — A world within words",
    template: "%s · lembavelle.",
  },
  description:
    "Discover extraordinary stories from independent African authors. Buy, read and publish books on lembavelle. — a publishing marketplace inspired by Lemba and Novelle.",
  applicationName: "lembavelle.",
  openGraph: {
    type: "website",
    siteName: "lembavelle.",
    locale: "en_ZM",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#14271F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
