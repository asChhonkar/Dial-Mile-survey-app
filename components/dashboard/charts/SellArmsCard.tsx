"use client";

import { Bar, BarChart, CartesianGrid, ErrorBar, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { TriangleAlert } from "lucide-react";
import type { SellArm } from "@/lib/analytics/types";
import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { ChartCard } from "./ChartCard";
import { TooltipBox } from "./TooltipBox";
import { TICK_STYLE, VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

const HEIGHT = 260;

interface ArmDatum extends SellArm {
  name: string;
  value: number;
  err: [number, number];
}

function ArmTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  const a = payload[0]?.payload as ArmDatum | undefined;
  if (!a) return null;
  return (
    <TooltipBox
      title={`Offer at ${a.arm}% of price paid`}
      rows={[
        { key: "r", color: VIZ.s1, label: "said yes", value: fmtPct(a.rate, 1) },
        { key: "ci", label: "95% interval", value: a.ciLow === null ? "—" : `${fmtPct(a.ciLow)}–${fmtPct(a.ciHigh)}` },
        { key: "n", label: "answered", value: fmtInt(a.n) },
      ]}
      footer={`Yes ${a.yes} · Not at this price ${a.low} · Never ${a.never}`}
    />
  );
}

interface TickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value: string; index: number };
  data: ArmDatum[];
}

function ArmTick({ x = 0, y = 0, payload, data }: TickProps) {
  const d = payload ? data[payload.index] : undefined;
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={12} textAnchor="middle" fill={VIZ.fg} fontSize={11}>
        {payload?.value}
      </text>
      <text dy={26} textAnchor="middle" fill={VIZ.tick} fontSize={10}>
        n={d?.n ?? 0}
      </text>
    </g>
  );
}

export function SellArmsCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const arms = s?.sellArms ?? [];
  const data: ArmDatum[] = arms.map((a) => ({
    ...a,
    name: `${a.arm}%`,
    value: a.rate ?? 0,
    err: a.rate !== null && a.ciLow !== null && a.ciHigh !== null ? [a.rate - a.ciLow, a.ciHigh - a.rate] : [0, 0],
  }));
  const totalN = arms.reduce((t, a) => t + a.n, 0);
  const smallArms = arms.filter((a) => a.n < 30);

  return (
    <ChartCard
      title="Would sell today: yes-rate by offer arm"
      subtitle={
        s ? (
          <>
            Offer as % of what they paid · bars = 95% Wilson interval · n = <span className="num">{fmtInt(totalN)}</span> owners
            who answered
          </>
        ) : null
      }
      state={stateFor((d) => d.sellArms.every((a) => a.n === 0))}
      {...common}
      height={HEIGHT}
      className={className}
      placeholderNote
      notes={
        s?.sellArmsTooFew ? (
          <p role="note" className="flex items-start gap-1.5 rounded-md border border-maybe/30 bg-maybe/10 px-2.5 py-1.5 text-xs text-maybe">
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Too few to compare: {smallArms.length} arm{smallArms.length === 1 ? " has" : "s have"} fewer than 30 answers (
              {smallArms.map((a) => `${a.arm}%: n=${a.n}`).join(", ")}). Differences between arms are not reliable yet.
            </span>
          </p>
        ) : null
      }
      summary={`Column chart of the share of owners who would sell at each offer arm, with 95% intervals. ${arms
        .map((a) => `${a.arm}%: ${fmtPct(a.rate)} of ${a.n}`)
        .join("; ")}.`}
      table={{
        columns: ["Offer arm", "n", "Yes", "Yes-rate", "95% low", "95% high"],
        rows: arms.map((a) => [`${a.arm}%`, fmtInt(a.n), fmtInt(a.yes), fmtPct(a.rate, 1), fmtPct(a.ciLow, 1), fmtPct(a.ciHigh, 1)]),
      }}
    >
      <BarChart
        responsive
        accessibilityLayer={false}
        style={{ width: "100%", height: HEIGHT }}
        data={data}
        margin={{ top: 12, right: 8, bottom: 8, left: -8 }}
      >
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <XAxis
          dataKey="name"
          tick={(p: Omit<TickProps, "data">) => <ArmTick {...p} data={data} />}
          tickLine={false}
          axisLine={{ stroke: VIZ.axis }}
          height={36}
          interval={0}
        />
        <YAxis
          domain={[0, 1]}
          ticks={[0, 0.25, 0.5, 0.75, 1]}
          tickFormatter={(v: number) => fmtPct(v)}
          tick={TICK_STYLE}
          tickLine={false}
          axisLine={false}
          width={48}
        />
        <Tooltip content={ArmTooltip} cursor={{ fill: "rgba(255,255,255,0.04)" }} isAnimationActive={false} />
        <Bar dataKey="value" fill={VIZ.s1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          <ErrorBar dataKey="err" width={10} stroke={VIZ.fg} strokeWidth={1.5} isAnimationActive={false} />
        </Bar>
      </BarChart>
    </ChartCard>
  );
}
