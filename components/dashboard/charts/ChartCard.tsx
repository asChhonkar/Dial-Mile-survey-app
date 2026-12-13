"use client";

import { useId, useState, type ReactNode } from "react";
import { Info, Inbox, RotateCcw, Table2, TriangleAlert } from "lucide-react";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { EMPTY_TEXT, PLACEHOLDER_NOTE } from "./chart-theme";

export type CardState = "loading" | "error" | "empty" | "ready";

export interface DataTableSpec {
  columns: string[];
  rows: (string | number)[][];
}

interface ChartCardProps {
  title: string;
  subtitle?: ReactNode;
  state: CardState;
  error?: string | null;
  onRetry?: () => void;
  /** Data is being refetched: hold the previous render at reduced opacity (no skeleton flash). */
  dimmed?: boolean;
  /** Show the "prices are placeholders" note. */
  placeholderNote?: boolean;
  /** Short screen-reader summary of what the chart shows. */
  summary?: string;
  /** Table twin of the chart: always available to screen readers, and visible via the Table toggle. */
  table?: DataTableSpec;
  /** Skeleton height in px (match the chart so nothing jumps). */
  height?: number;
  notes?: ReactNode;
  className?: string;
  children?: ReactNode;
}

export function ChartCard({
  title,
  subtitle,
  state,
  error,
  onRetry,
  dimmed,
  placeholderNote,
  summary,
  table,
  height = 220,
  notes,
  className,
  children,
}: ChartCardProps) {
  const [showTable, setShowTable] = useState(false);
  const titleId = useId();
  const ready = state === "ready";

  return (
    <Card aria-labelledby={titleId} className={cn("flex flex-col", className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle id={titleId}>{title}</CardTitle>
          {subtitle ? <CardDescription>{subtitle}</CardDescription> : null}
        </div>
        {ready && table ? (
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={showTable}
            onClick={() => setShowTable((v) => !v)}
            className="-mr-1 -mt-1 shrink-0"
          >
            <Table2 aria-hidden="true" />
            {showTable ? "Chart" : "Table"}
          </Button>
        ) : null}
      </div>

      <div className={cn("relative min-w-0 flex-1 transition-opacity duration-200", dimmed && ready && "opacity-55")} aria-busy={dimmed || state === "loading"}>
        {state === "loading" ? (
          <div style={{ height }} className="flex flex-col justify-end gap-2">
            <Skeleton className="h-full w-full rounded-lg" />
            <span className="sr-only">Loading {title}</span>
          </div>
        ) : state === "error" ? (
          <div style={{ minHeight: height }} role="alert" className="flex flex-col items-center justify-center gap-3 text-center">
            <TriangleAlert className="size-5 text-maybe" aria-hidden="true" />
            <p className="max-w-sm text-sm text-fg">Couldn’t load this chart.</p>
            {error ? <p className="max-w-sm text-xs text-muted">{error}</p> : null}
            {onRetry ? (
              <Button size="sm" onClick={onRetry}>
                <RotateCcw aria-hidden="true" /> Retry
              </Button>
            ) : null}
          </div>
        ) : state === "empty" ? (
          <div style={{ minHeight: height }} className="flex flex-col items-center justify-center gap-2 text-center">
            <Inbox className="size-5 text-muted" aria-hidden="true" />
            <p className="text-sm text-muted">{EMPTY_TEXT}</p>
          </div>
        ) : showTable && table ? (
          <DataTable title={title} table={table} />
        ) : (
          <figure className="m-0 min-w-0">
            {summary ? <figcaption className="sr-only">{summary}</figcaption> : null}
            <div aria-hidden={table ? true : undefined} className="min-w-0">
              {children}
            </div>
            {table ? <DataTable title={title} table={table} srOnly /> : null}
          </figure>
        )}
      </div>

      {notes || placeholderNote ? (
        <div className="mt-3 space-y-1.5 border-t border-line pt-3">
          {notes}
          {placeholderNote ? (
            <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted">
              <Info className="mt-px size-3.5 shrink-0 text-gold" aria-hidden="true" />
              {PLACEHOLDER_NOTE}
            </p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function DataTable({ title, table, srOnly }: { title: string; table: DataTableSpec; srOnly?: boolean }) {
  return (
    <div className={srOnly ? "sr-only" : "max-h-80 overflow-auto rounded-lg border border-line"} tabIndex={srOnly ? undefined : 0}>
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{title} (data table)</caption>
        <thead className="sticky top-0 bg-ink-800 text-muted">
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col" className="px-3 py-2 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i} className="border-t border-line">
              {r.map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="px-3 py-1.5 font-normal text-fg">
                    {cell}
                  </th>
                ) : (
                  <td key={j} className="num px-3 py-1.5 text-fg">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
