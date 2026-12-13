"use client";

import type { ReactNode } from "react";
import type { CountRow, DashboardSummary, Distribution } from "@/lib/analytics/types";
import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { niceScale } from "@/lib/dashboard/chart-geometry";
import { ChartCard } from "./ChartCard";
import { SubDialGrid } from "./dial/SubDialGrid";
import { TrackList } from "./dial/TrackList";
import { VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

/** Up to this many single-choice answers get chronograph sub-dials; longer or pick-several lists get minute tracks. */
const MAX_DIALS = 6;

interface DistributionCardProps {
  title: string;
  pick: (s: DashboardSummary) => Distribution;
  /** What the base counts, e.g. "respondents", "owners". */
  baseLabel?: string;
  /** Rank by n (nominal categories). Ordered scales (budget, interest…) keep the API order. */
  sortDesc?: boolean;
  /** Multi-select question: percentages are of respondents and can add up to more than 100%. */
  multi?: boolean;
  limit?: number;
  notes?: ReactNode;
  placeholderNote?: boolean;
  className?: string;
}

export function DistributionCard({
  title,
  pick,
  baseLabel = "respondents",
  sortDesc,
  multi,
  limit,
  notes,
  placeholderNote,
  className,
}: DistributionCardProps) {
  const { s, stateFor, common } = useSummaryView();
  const dist = s ? pick(s) : null;
  let rows: CountRow[] = dist ? dist.rows.filter((r) => r.n > 0 || !sortDesc) : [];
  if (sortDesc) rows = [...rows].sort((a, b) => b.n - a.n);
  const hidden = limit && rows.length > limit ? rows.slice(limit) : [];
  if (limit) rows = rows.slice(0, limit);
  const base = dist?.base ?? 0;
  const usePct = rows.some((r) => r.pct !== null);
  const top = rows.reduce<CountRow | null>((m, r) => (!m || r.n > m.n ? r : m), null);
  const share = (r: CountRow) => r.pct ?? (base > 0 ? r.n / base : 0);
  const asDials = !multi && rows.length > 0 && rows.length <= MAX_DIALS;
  const scale = niceScale(Math.max(0, ...rows.map((r) => (usePct ? (r.pct ?? 0) : r.n))), { fraction: usePct });
  const tooltip = (r: CountRow) => [
    { key: "n", label: `of ${fmtInt(base)} ${baseLabel}`, value: fmtInt(r.n) },
    { key: "p", label: "share", value: fmtPct(r.pct, 1) },
  ];

  return (
    <ChartCard
      title={title}
      subtitle={
        dist ? (
          <>
            n = <span className="num">{fmtInt(base)}</span> {baseLabel}
            {asDials ? " · each dial: share of all, full turn = 100%" : ""}
            {multi ? " · pick several, so totals pass 100%" : ""}
          </>
        ) : null
      }
      state={stateFor((d) => pick(d).base === 0 || pick(d).rows.every((r) => r.n === 0))}
      {...common}
      height={asDials ? (rows.length <= 3 ? 150 : 300) : Math.max(160, Math.min(rows.length || 5, 10) * 38)}
      placeholderNote={placeholderNote}
      notes={
        hidden.length || notes ? (
          <>
            {hidden.length ? (
              <p className="text-[11px] text-muted">
                + {hidden.length} smaller categories ({fmtInt(hidden.reduce((a, r) => a + r.n, 0))} responses) shown in the table view.
              </p>
            ) : null}
            {notes}
          </>
        ) : null
      }
      className={className}
      summary={
        top
          ? `${title}. Base ${fmtInt(base)} ${baseLabel}. Largest: ${top.label}, ${fmtInt(top.n)}${top.pct !== null ? ` (${fmtPct(top.pct)})` : ""}.`
          : undefined
      }
      table={
        dist
          ? {
              columns: ["Answer", "n", `% of ${baseLabel}`],
              rows: [...rows, ...hidden].map((r) => [r.label, fmtInt(r.n), fmtPct(r.pct, 1)]),
            }
          : undefined
      }
    >
      {asDials ? (
        <SubDialGrid
          items={rows.map((r) => ({
            key: r.key,
            label: r.label,
            value: share(r),
            display: fmtPct(share(r), 1),
            caption: `n = ${fmtInt(r.n)}`,
            tooltip: tooltip(r),
          }))}
        />
      ) : (
        <TrackList
          scale={scale}
          format={(v) => (usePct ? fmtPct(v) : fmtInt(v))}
          items={rows.map((r) => ({
            key: r.key,
            label: r.label,
            tracks: [{ value: usePct ? (r.pct ?? 0) : r.n, display: usePct ? fmtPct(r.pct) : fmtInt(r.n), color: VIZ.s1 }],
            tooltip: tooltip(r),
          }))}
        />
      )}
    </ChartCard>
  );
}
