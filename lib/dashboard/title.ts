import { isDashboardPreviewOpen } from "@/lib/loopback";

/** "preview" while DASHBOARD_PREVIEW_OPEN=1 (DEPLOY-PLAN.md §4.2), otherwise "local". */
export function dashboardMode(): "preview" | "local" {
  return isDashboardPreviewOpen() ? "preview" : "local";
}

/** Browser-tab title for a dashboard page; says which mode the dashboard is in. */
export function dashboardTitle(page?: string): string {
  const mode = dashboardMode();
  return page ? `${page} · Mile & Dial survey dashboard (${mode})` : `Mile & Dial · Survey dashboard (${mode})`;
}
