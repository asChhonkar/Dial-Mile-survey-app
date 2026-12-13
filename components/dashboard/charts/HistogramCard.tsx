"use client";

import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { CountRow, DashboardSummary, Distribution } from "@/lib/analytics/types";
import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { ChartCard } from "./ChartCard";
import { TooltipBox } from "./TooltipBox";
import { TICK_STYLE, VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

const HEIGHT = 240;

function HistTooltip({ active, payload, base, baseLabel }: TooltipContentProps & { base: number; baseLabel: string }) {
  if (!active || !payload?.length) return null;
  const r = payload[0]?.payload as CountRow | undefined;
  if (!r) return null;
  return (
    <TooltipBox
      title={r.label}
      rows={[
        { key: "n", color: VIZ.s1, label: `of ${fmtInt(base)} ${baseLabel}`, value: fmtInt(r.n) },
        { key: "p", label: "share", value: fmtPct(r.pct, 1) },
      ]}
    />
  );
}

interface HistogramCardProps {
  title: string;
  subtitle: (d: Distribution) => ReactNode;
  pick: (s: DashboardSummary) => Distribution;
  baseLabel: string;
  /** Format an x-axis tick from the row (short). */
  tickLabel?: (r: CountRow) => string;
  placeholderNote?: boolean;
  notes?: ReactNode;
  className?: string;
}

/** Column chart over ordered stops (e.g. rupee price bands, % of price paid). */
export function HistogramCard({ title, subtitle, pick, baseLabel, tickLabel, placeholderNote, notes, className }: HistogramCardProps) {
  const { s, stateFor, common } = useSummaryView();
  const dist = s ? pick(s) : null;
  const data = (dist?.rows ?? []).map((r) => ({ ...r, tick: tickLabel ? tickLabel(r) : r.label }));
  const mode = data.reduce<(typeof data)[number] | null>((m, r) => (!m || r.n > m.n ? r : m), null);

  const base = dist?.base ?? 0;

  return (
    <ChartCard
      title={title}
      subtitle={dist ? subtitle(dist) : null}
      state={stateFor((d) => pick(d).base === 0)}
      {...common}
      height={HEIGHT}
      placeholderNote={placeholderNote}
      notes={notes}
      className={className}
      summary={mode ? `${title}. Base ${fmtInt(dist?.base ?? 0)} ${baseLabel}. Most common: ${mode.label} (${fmtInt(mode.n)}).` : undefined}
      table={{
        columns: ["Answer", "n", `% of ${baseLabel}`],
        rows: data.map((r) => [r.label, fmtInt(r.n), fmtPct(r.pct, 1)]),
      }}
    >
      <BarChart
        responsive
        accessibilityLayer={false}
        style={{ width: "100%", height: HEIGHT }}
        data={data}
        margin={{ top: 12, right: 8, bottom: 0, left: -12 }}
        barCategoryGap={2}
      >
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <XAxis dataKey="tick" tick={TICK_STYLE} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval="preserveStartEnd" minTickGap={8} />
        <YAxis allowDecimals={false} tick={TICK_STYLE} tickLine={false} axisLine={false} width={44} />
        <Tooltip
          content={(p: TooltipContentProps) => <HistTooltip {...p} base={base} baseLabel={baseLabel} />}
          cursor={{ fill: "rgba(255,255,255,0.04)" }} isAnimationActive={false} />
        <Bar dataKey="n" fill={VIZ.s1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ChartCard>
  );
}
