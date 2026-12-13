"use client";

import { useId, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox, RotateCcw, Search, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtInt } from "@/lib/dashboard/format";

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const id = useId();
  return (
    <div className="relative w-full sm:w-72">
      <label htmlFor={id} className="sr-only">
        Search
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-line bg-ink-800 pl-9 pr-3 text-sm text-fg placeholder:text-muted hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan pointer-coarse:min-h-11"
      />
    </div>
  );
}

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPage,
  busy,
}: {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
  busy?: boolean;
}) {
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav aria-label="Pagination" className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
      <p aria-live="polite">
        Showing <span className="num text-fg">{fmtInt(first)}</span>–<span className="num text-fg">{fmtInt(last)}</span> of{" "}
        <span className="num text-fg">{fmtInt(total)}</span>
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => onPage(page - 1)} disabled={page <= 1 || busy} aria-label="Previous page">
          <ChevronLeft aria-hidden="true" /> Prev
        </Button>
        <span className="num">
          {page} / {pageCount}
        </span>
        <Button size="sm" onClick={() => onPage(page + 1)} disabled={page >= pageCount || busy} aria-label="Next page">
          Next <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
      <span className="sr-only">Loading table</span>
    </div>
  );
}

export function TableMessage({ kind, message, onRetry }: { kind: "empty" | "error"; message?: ReactNode; onRetry?: () => void }) {
  return (
    <div role={kind === "error" ? "alert" : undefined} className="flex flex-col items-center justify-center gap-3 py-14 text-center">
      {kind === "error" ? <TriangleAlert className="size-5 text-maybe" aria-hidden="true" /> : <Inbox className="size-5 text-muted" aria-hidden="true" />}
      <p className="text-sm text-fg">{kind === "error" ? "Couldn’t load the table." : "No responses match these filters"}</p>
      {message ? <p className="max-w-md text-xs text-muted">{message}</p> : null}
      {onRetry ? (
        <Button size="sm" onClick={onRetry}>
          <RotateCcw aria-hidden="true" /> Retry
        </Button>
      ) : null}
    </div>
  );
}
