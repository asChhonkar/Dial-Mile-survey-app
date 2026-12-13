"use client";

import type { ReactNode } from "react";
import { DashboardProvider } from "@/lib/dashboard/dashboard-context";
import { ProductFooter } from "./Brand";
import { MobileNav, Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

/** Client shell: provider (URL filters + shared summary + 30 s refresh), sidebar, top bar. */
export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <DashboardProvider>
      <ShellFrame>{children}</ShellFrame>
    </DashboardProvider>
  );
}

function ShellFrame({ children }: { children: ReactNode }) {
  return (
    <div className="dash-glow flex min-h-dvh w-full flex-col min-[769px]:flex-row">
      <a
        href="#dashboard-main"
        className="sr-only z-50 rounded-lg bg-gold px-3 py-2 text-sm font-medium text-ink-950 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to main content
      </a>
      <Sidebar />
      <MobileNav />
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <TopBar />
          <main id="dashboard-main" tabIndex={-1} className="pt-6 outline-none">
            {children}
          </main>
          <ProductFooter />
        </div>
      </div>
    </div>
  );
}
