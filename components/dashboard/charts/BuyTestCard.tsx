"use client";

import { Bar, BarChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { BuyCell } from "@/lib/analytics/types";
import { fmtInt, fmtPct, fmtRupees, fmtRupeesCompact } from "@/lib/dashboard/format";
import { ChartCard } from "./ChartCard";
import { Legend, TooltipBox } from "./TooltipBox";
import { TICK_STYLE, VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

interface CellDatum extends BuyCell {
  name: string;
  yesShare: number;
  definitelyShare: number;
  maybeShare: number;
  noShare: number;
}

function share(part: number, n: number) {
  return n > 0 ? part / n : 0;
}

function CellTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  const c = payload[0]?.payload as CellDatum | undefined;
  if (!c) return null;
  return (
    <TooltipBox
      title={`${c.watchName} at ${c.arm}% (${fmtRupees(c.usedPrice)})`}
      rows={[
        { key: "y", color: VIZ.yes, label: `Would buy (${fmtInt(c.yes)})`, value: fmtPct(c.yesShare) },
        { key: "d", label: `of them definitely (${fmtInt(c.definitely)})`, value: fmtPct(c.definitelyShare) },
        { key: "m", color: VIZ.maybe, label: `Maybe (${fmtInt(c.maybe)})`, value: fmtPct(c.maybeShare) },
        { key: "x", color: VIZ.no, label: `No (${fmtInt(c.no)})`, value: fmtPct(c.noShare) },
      ]}
      footer={`n = ${fmtInt(c.n)} · new ${fmtRupees(c.newPrice)} · market estimate ${fmtRupees(c.refPrice)}`}
    />
  );
}

interface CellTickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value: string; index: number };
  cells: CellDatum[];
}

/** Two-line row label: arm · used price, then n (never wrapped mid-phrase by Recharts). */
function CellTick({ x = 0, y = 0, payload, cells }: CellTickProps) {
  const c = payload ? cells[payload.index] : undefined;
  if (!c) return null;
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={-6} dy={-2} textAnchor="end" fill={VIZ.fg} fontSize={11}>
        {c.arm}% · {fmtRupeesCompact(c.usedPrice)}
      </text>
      <text x={-6} dy={11} textAnchor="end" fill={VIZ.tick} fontSize={10}>
        n={c.n}
      </text>
    </g>
  );
}

function WatchChart({ cells }: { cells: CellDatum[] }) {
  const height = cells.length * 38 + 24;
  return (
    <BarChart
      responsive
      accessibilityLayer={false}
      layout="vertical"
      style={{ width: "100%", height }}
      data={cells}
      margin={{ top: 0, right: 8, bottom: 0, left: 0 }}
      barCategoryGap={8}
    >
      <XAxis
        type="number"
        domain={[0, 1]}
        ticks={[0, 0.5, 1]}
        tickFormatter={(v: number) => fmtPct(v)}
        tick={TICK_STYLE}
        tickLine={false}
        axisLine={false}
        height={20}
      />
      <YAxis
        type="category"
        dataKey="name"
        tick={(p: Omit<CellTickProps, "cells">) => <CellTick {...p} cells={cells} />}
        tickLine={false}
        axisLine={false}
        width={96}
        interval={0}
      />
      <Tooltip content={CellTooltip} cursor={{ fill: VIZ.cursor }} isAnimationActive={false} />
      {/* 2px surface-coloured stroke = the surface gap between stacked segments. */}
      <Bar dataKey="yesShare" stackId="a" fill={VIZ.yes} stroke={VIZ.surface} strokeWidth={2} maxBarSize={20} isAnimationActive={false} />
      <Bar dataKey="maybeShare" stackId="a" fill={VIZ.maybe} stroke={VIZ.surface} strokeWidth={2} maxBarSize={20} isAnimationActive={false} />
      <Bar
        dataKey="noShare"
        stackId="a"
        fill={VIZ.no}
        stroke={VIZ.surface}
        strokeWidth={2}
        maxBarSize={20}
        radius={[0, 4, 4, 0]}
        isAnimationActive={false}
      />
    </BarChart>
  );
}

export function BuyTestCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  // Only the watches in today's survey are charted; answers about earlier ones are counted in the note.
  const earlier = (s?.buyTest ?? []).filter((c) => c.unlisted).reduce((t, c) => t + c.n, 0);
  const cells: CellDatum[] = (s?.buyTest ?? []).filter((c) => !c.unlisted).map((c) => ({
    ...c,
    name: `${c.arm}% · ${fmtRupeesCompact(c.usedPrice)} · n=${c.n}`,
    yesShare: share(c.yes, c.n),
    definitelyShare: share(c.definitely, c.n),
    maybeShare: share(c.maybe, c.n),
    noShare: share(c.no, c.n),
  }));
  const watches = Array.from(new Map(cells.map((c) => [c.watchId, c])).values());
  const totalAnswers = cells.reduce((t, c) => t + c.n, 0);

  return (
    <ChartCard
      title="Buy test: would they buy it certified pre-owned?"
      subtitle={
        s ? (
          <>
            Each person sees only watches that fit their budget · arm = % of the watch’s estimated market price · Yes = definitely + probably ·{" "}
            <span className="num">{fmtInt(totalAnswers)}</span> answers
          </>
        ) : null
      }
      state={stateFor((d) => d.buyTest.every((c) => c.unlisted || c.n === 0))}
      {...common}
      height={300}
      className={className}
      priceNote
      notes={
        earlier > 0 ? (
          <p className="text-[11px] leading-4 text-muted">
            <span className="num">{fmtInt(earlier)}</span> answers from earlier survey versions (other watches or price levels) are not charted.
          </p>
        ) : null
      }
      summary={`Stacked bars per watch and price arm. ${cells
        .map((c) => `${c.watchName} ${c.arm}%: ${fmtPct(c.yesShare)} yes of ${c.n}`)
        .join("; ")}.`}
      table={{
        columns: ["Watch × arm", "Price shown", "n", "Would buy", "Definitely", "Maybe", "No", "Would buy %", "Definitely %"],
        rows: cells.map((c) => [
          `${c.watchName} · ${c.arm}%`,
          fmtRupees(c.usedPrice),
          fmtInt(c.n),
          fmtInt(c.yes),
          fmtInt(c.definitely),
          fmtInt(c.maybe),
          fmtInt(c.no),
          fmtPct(c.yesShare, 1),
          fmtPct(c.definitelyShare, 1),
        ]),
      }}
    >
      <Legend
        items={[
          { label: "Would buy", color: VIZ.yes },
          { label: "Maybe", color: VIZ.maybe },
          { label: "No", color: VIZ.no },
        ]}
      />
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-2">
        {watches.map((w) => {
          const own = cells.filter((c) => c.watchId === w.watchId);
          return (
            <div key={w.watchId} className="min-w-0">
              <h3 className="mb-1 text-xs font-medium text-fg">
                {w.watchName} <span className="font-normal text-muted">· new {fmtRupees(w.newPrice)}</span>
              </h3>
              <WatchChart cells={own} />
            </div>
          );
        })}
      </div>
    </ChartCard>
  );
}
