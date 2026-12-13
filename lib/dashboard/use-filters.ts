"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { DashboardFilters } from "@/lib/analytics/types";
import { DEFAULT_FILTERS, filtersToQuery, hasActiveFilters, parseFilters } from "./filters";

/**
 * Filters live in the URL query (bookmarkable, survive navigation).
 * Must be used under a <Suspense> boundary (useSearchParams).
 */
export function useFilters() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const filters = useMemo(() => parseFilters(params), [params]);
  const query = useMemo(() => filtersToQuery(filters), [filters]);

  const replace = useCallback(
    (next: DashboardFilters) => {
      const qs = filtersToQuery(next);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router],
  );

  /** Merge a patch; pass `undefined` for a key to clear it. */
  const setFilters = useCallback(
    (patch: Partial<DashboardFilters>) => replace({ ...filters, ...patch }),
    [filters, replace],
  );

  const resetFilters = useCallback(() => replace(DEFAULT_FILTERS), [replace]);

  return { filters, query, setFilters, resetFilters, isFiltered: hasActiveFilters(filters) };
}
