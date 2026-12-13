"use client";

import { usePathname } from "next/navigation";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/lib/dashboard/dashboard-context";
import { useNow } from "@/lib/dashboard/use-now";
import { fmtDateTimeFull, fmtInt, timeAgo } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, isActive } from "./nav";
import { FilterBar } from "./FilterBar";
import { ThemeToggle } from "./ThemeToggle";

function Freshness() {
  const { summary, refresh } = useDashboard();
  const now = useNow();
  const last = summary.data?.lastResponseAt ?? null;
  const busy = summary.isLoading || summary.isRefreshing;
  const refreshFailed = summary.error && !summary.isBlockingError;

  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <span className="flex items-center gap-1.5" aria-live="polite">
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", summary.data ? "bg-yes" : "bg-muted")} />
        {summary.data ? (
          <span title={last ? fmtDateTimeFull(last) : undefined}>
            Last response <span className="text-fg">{now === null ? "…" : timeAgo(last, now)}</span>
          </span>
        ) : (
          <span>Waiting for data…</span>
        )}
      </span>
      {refreshFailed ? (
        <span className="flex items-center gap-1 text-maybe" role="status">
          <TriangleAlert className="size-3.5" aria-hidden="true" /> refresh failed
        </span>
      ) : null}
      <span className="hidden sm:inline">· auto-refresh 30 s</span>
      <Button size="icon" variant="ghost" onClick={refresh} aria-label="Refresh data now" title="Refresh now" aria-busy={busy}>
        <RefreshCw aria-hidden="true" className={cn(busy && "animate-dash-spin")} />
      </Button>
    </div>
  );
}

function DemoBanner() {
  const { summary } = useDashboard();
  const n = summary.data?.demoCount ?? 0;
  const hidden = summary.data?.filters.demo === "exclude";
  if (n <= 0) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-lg border border-maybe/30 bg-maybe/10 px-3 py-2 text-xs text-maybe sm:items-center">
      <TriangleAlert className="mt-px size-4 shrink-0 sm:mt-0" aria-hidden="true" />
      <span>
        Includes <span className="num font-semibold">{fmtInt(n)}</span> demo responses{hidden ? " (hidden by the Demo filter)" : ""} ·{" "}
        <code className="rounded bg-black/30 px-1.5 py-0.5 light:bg-tint/[0.08] font-mono text-[11px] text-fg">npm run unseed</code> to remove
      </span>
    </div>
  );
}

export function TopBar() {
  const pathname = usePathname();
  const page = NAV_ITEMS.find((n) => isActive(pathname, n.href)) ?? NAV_ITEMS[0];

  return (
    <header className="space-y-4 border-b border-line pb-5">
      {/* Phones: title + theme switch on the first row (switch stays top-right), freshness below. Wider: one row. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight text-fg">{page.label}</h1>
          <p className="text-xs text-muted">{page.description}</p>
        </div>
        <ThemeToggle className="sm:order-last" />
        <div className="flex basis-full sm:basis-auto">
          <Freshness />
        </div>
      </div>
      <FilterBar />
      <DemoBanner />
    </header>
  );
}
