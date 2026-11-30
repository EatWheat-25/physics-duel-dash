import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter_Tight, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ErrorListener } from "@/components/error-listener";
import { ThemeSync } from "@/components/theme-sync";
import { InlineScript } from "@/components/inline-script";
import { themeScript } from "@/lib/theme";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { SplashScreen } from "@/components/splash-screen";
import { SplashController } from "@/components/splash-controller";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Only for the "Tradene" wordmark in the logo.
const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  weight: ["600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const description =
  "Tradene, from Friends Chemicals. Find verified chemical manufacturers, importers and suppliers across Pakistan. Search by name or CAS number, compare specifications and contact sellers directly.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Tradene by Friends Chemicals — Pakistan's chemical marketplace",
    template: "%s — Tradene",
  },
  description,
  // How links look when shared on WhatsApp, Facebook, LinkedIn and X. Pages
  // with their own picture (products, demands) replace the image. No title or
  // description here: apps fall back to each page's own.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_PK",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#111111" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${jakarta.variable} ${interTight.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body className="flex min-h-full flex-col">
        <SplashScreen />
        <SplashController />
        <ThemeSync />
        {children}
        <ErrorListener />
        {/* Visitor numbers and page speed, in the Vercel dashboard. No cookies. */}
        <Suspense fallback={null}>
          <Analytics />
          <SpeedInsights />
        </Suspense>
      </body>
    </html>
  );
}
