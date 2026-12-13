"use client";

import type { DashboardSummary } from "@/lib/analytics/types";
import { useDashboard } from "@/lib/dashboard/dashboard-context";
import type { CardState } from "./ChartCard";

/** Shared summary + helpers that turn fetch state into a ChartCard state. */
export function useSummaryView() {
  const { summary, filters } = useDashboard();
  const s = summary.data;

  function stateFor(isEmpty: (d: DashboardSummary) => boolean): CardState {
    if (summary.isBlockingError) return "error";
    if (!s) return "loading";
    return isEmpty(s) ? "empty" : "ready";
  }

  return {
    s,
    filters,
    stateFor,
    common: {
      error: summary.error?.message ?? null,
      onRetry: summary.retry,
      dimmed: summary.isRefreshing || summary.isStale,
    },
  };
}
