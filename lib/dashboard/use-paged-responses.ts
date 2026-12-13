"use client";

import { useEffect, useState } from "react";
import type { ResponseSort, ResponsesPage } from "@/lib/analytics/types";
import { useDashboard } from "./dashboard-context";
import { useDashboardData } from "./use-dashboard-data";
import { withParams } from "./filters";

export const PAGE_SIZE = 25;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Server-paged GET /api/dashboard/responses for the current URL filters.
 * Search is debounced; the page resets to 1 whenever filters, search or sort change.
 */
export function usePagedResponses({ consentOnly = false }: { consentOnly?: boolean } = {}) {
  const { filters, filterQuery, refreshSignal } = useDashboard();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<ResponseSort>("received_desc");

  useEffect(() => {
    const t = window.setTimeout(() => setQ(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [search]);

  // Page is tied to the query it belongs to, so a new query starts at page 1 without an effect.
  const pageKey = `${filterQuery}|${q}|${sort}|${consentOnly}`;
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 });
  const page = pageState.key === pageKey ? pageState.page : 1;
  const setPage = (p: number) => setPageState({ key: pageKey, page: Math.max(1, p) });

  const url = withParams("/api/dashboard/responses", filters, {
    page,
    pageSize: PAGE_SIZE,
    q: q || undefined,
    sort,
    consent: consentOnly ? 1 : undefined,
  });
  const result = useDashboardData<ResponsesPage>(url, refreshSignal);

  const total = result.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return { ...result, search, setSearch, q, sort, setSort, page, setPage, total, pageCount };
}
