import { Suspense } from "react";
import { assertLocalOnly } from "@/lib/local-only";
import { isDashboardPreviewOpen } from "@/lib/loopback";
import { DashboardShell } from "@/components/dashboard/shell/DashboardShell";
import { ShellSkeleton } from "@/components/dashboard/shell/ShellSkeleton";

/**
 * Dashboard shell (LOCAL-BUILD-PLAN.md §8). No login: local only (§7.6), or open to
 * anyone with the address while DASHBOARD_PREVIEW_OPEN=1 (DEPLOY-PLAN.md §4.2).
 * The client shell reads filters from the URL (useSearchParams), so it sits inside Suspense
 * (Cache Components is on: URL data must stream behind a boundary).
 */
export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  assertLocalOnly();
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <DashboardShell preview={isDashboardPreviewOpen()}>{children}</DashboardShell>
    </Suspense>
  );
}
