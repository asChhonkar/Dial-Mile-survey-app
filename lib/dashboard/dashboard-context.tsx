"use client";

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DashboardFilters, DashboardSummary } from "@/lib/analytics/types";
import { useFilters } from "./use-filters";
import { useDashboardData, type DataResult } from "./use-dashboard-data";
import { withParams } from "./filters";

export const AUTO_REFRESH_MS = 30_000;

interface DashboardContextValue {
  filters: DashboardFilters;
  /** Filter query string without "?" (defaults omitted). Sidebar links append it. */
  filterQuery: string;
  isFiltered: boolean;
  setFilters: (patch: Partial<DashboardFilters>) => void;
  resetFilters: () => void;
  /** The shared summary for the current filters (one fetch feeds the shell and every chart page). */
  summary: DataResult<DashboardSummary>;
  /** Bumped every 30 s while the tab is visible, and by refresh(). Page hooks pass it to useDashboardData. */
  refreshSignal: number;
  refresh: () => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

/** Owns filters (URL), the 30 s auto-refresh clock and the shared summary fetch. */
export function DashboardProvider({ children }: { children: ReactNode }) {
  const { filters, query, setFilters, resetFilters, isFiltered } = useFilters();
  const [refreshSignal, setRefreshSignal] = useState(0);
  const lastTick = useRef(0);

  const refresh = useCallback(() => {
    lastTick.current = Date.now();
    setRefreshSignal((s) => s + 1);
  }, []);

  useEffect(() => {
    lastTick.current = Date.now();
    // Auto-refresh pauses while the tab is hidden; catch up as soon as it is visible again.
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastTick.current >= AUTO_REFRESH_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const summary = useDashboardData<DashboardSummary>(withParams("/api/dashboard/summary", filters), refreshSignal);

  const value = useMemo<DashboardContextValue>(
    () => ({
      filters,
      filterQuery: query,
      isFiltered,
      setFilters,
      resetFilters,
      summary,
      refreshSignal,
      refresh,
    }),
    [filters, query, isFiltered, setFilters, resetFilters, summary, refreshSignal, refresh],
  );

  return <DashboardContext value={value}>{children}</DashboardContext>;
}

export function useDashboard(): DashboardContextValue {
  const ctx = use(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used inside <DashboardProvider>");
  return ctx;
}
