import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
      ? "Partner-preview dashboard for the Mile & Dial pre-owned watch survey. Demo data only."
      : "Local-only dashboard for the Mile & Dial pre-owned watch survey.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-ink-950 text-fg">{children}</body>
    </html>
  );
}
