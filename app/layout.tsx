import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/lib/dashboard/theme";
import { dashboardMode, dashboardTitle } from "@/lib/dashboard/title";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: dashboardTitle(),
  description:
    dashboardMode() === "preview"
      ? "Partner-preview dashboard for the Dial&Mile pre-owned watch survey. Demo data only."
      : "Local-only dashboard for the Dial&Mile pre-owned watch survey.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is corrected before first paint by the inline script below (saved choice or
    // ?theme=), so the DOM can differ from this markup: suppressHydrationWarning keeps the DOM value.
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-ink-950 text-fg">{children}</body>
    </html>
  );
}
