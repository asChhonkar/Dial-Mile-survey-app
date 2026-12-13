"use client";

import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { DashboardProvider } from "@/lib/dashboard/dashboard-context";
import { ProductFooter } from "./Brand";
import { MobileNav, Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

/** Client shell: provider (URL filters + shared summary + 30 s refresh), sidebar, top bar. */
export function DashboardShell({ children, preview = false }: { children: ReactNode; preview?: boolean }) {
  return (
    <DashboardProvider>
      <ShellFrame preview={preview}>{children}</ShellFrame>
    </DashboardProvider>
  );
}

/** Shown on every dashboard page while DASHBOARD_PREVIEW_OPEN=1 (DEPLOY-PLAN.md §4.2). */
function PreviewBanner() {
  return (
    <div
      role="status"
      data-testid="preview-banner"
      className="mb-5 flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-gold sm:items-center"
    >
      <TriangleAlert className="mt-px size-4 shrink-0 sm:mt-0" aria-hidden="true" />
      <span>
        <span className="font-semibold">Preview mode: no login. Demo data only.</span> Anyone with this address can open it, so
        don&apos;t enter real contact details in the form.
      </span>
    </div>
  );
}

function ShellFrame({ children, preview }: { children: ReactNode; preview: boolean }) {
  return (
    <div className="dash-glow flex min-h-dvh w-full flex-col min-[769px]:flex-row">
      <a
        href="#dashboard-main"
        className="sr-only z-50 rounded-lg bg-gold px-3 py-2 text-sm font-medium text-ink-950 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to main content
      </a>
      <Sidebar preview={preview} />
      <MobileNav preview={preview} />
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {preview ? <PreviewBanner /> : null}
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
