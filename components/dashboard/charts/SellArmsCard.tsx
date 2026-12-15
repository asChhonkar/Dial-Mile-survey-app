"use client";

import type { CSSProperties } from "react";
import { TriangleAlert } from "lucide-react";
import type { SellArm } from "@/lib/analytics/types";
import { arcPath, clamp01, polar } from "@/lib/dashboard/chart-geometry";
import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { ChartCard } from "./ChartCard";
import { TooltipBox } from "./TooltipBox";
import { MinuteTrack } from "./dial/Dial";
import { VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

/** Gauge runs 0% at 8 o'clock to 100% at 4 o'clock (240°), the same scale for every arm. */
const START = -120;
const SWEEP = 240;
const CX = 60;
const CY = 58;
const ang = (v: number) => START + SWEEP * clamp01(v);

function ArmGauge({ arm }: { arm: SellArm }) {
  const hasRate = arm.rate !== null;
  const hasCi = arm.ciLow !== null && arm.ciHigh !== null;
  const needle = ang(arm.rate ?? 0);
  const [x0, y0] = polar(CX, CY, 51, START);
  const [x1, y1] = polar(CX, CY, 51, START + SWEEP);
  return (
    <svg viewBox="0 0 120 100" className="mx-auto block h-auto w-full max-w-[150px]" aria-hidden="true" focusable="false">
      <MinuteTrack cx={CX} cy={CY} r={41} len={4} majorBoost={3} startDeg={START} sweepDeg={SWEEP} divisions={20} majorEvery={5} />
      <text x={x0 - 1} y={y0 + 13} fontSize={10} fill={VIZ.tick} textAnchor="middle" className="num">
        0
      </text>
      <text x={x1 + 1} y={y1 + 13} fontSize={10} fill={VIZ.tick} textAnchor="middle" className="num">
        100
      </text>
      <path d={arcPath(CX, CY, 34, START, START + SWEEP)} fill="none" stroke={VIZ.track} strokeWidth={7} />
      {hasCi ? (
        <path
          d={arcPath(CX, CY, 34, ang(arm.ciLow ?? 0), ang(arm.ciHigh ?? 0))}
          fill="none"
          stroke={VIZ.s1}
          strokeOpacity={0.45}
          strokeWidth={7}
          className="animate-dash-fade"
        />
      ) : null}
      {hasRate ? (
        <g
          className="animate-dial-sweep"
          style={{ transformOrigin: `${CX}px ${CY}px`, transform: `rotate(${needle}deg)`, "--dial-from": `${START}deg` } as CSSProperties}
        >
          <line x1={CX} y1={CY + 6} x2={CX} y2={CY - 37} stroke={VIZ.fg} strokeWidth={1.6} strokeLinecap="round" />
        </g>
      ) : null}
      <circle cx={CX} cy={CY} r={3.4} fill={VIZ.s1} stroke={VIZ.surface} strokeWidth={1.5} />
    </svg>
  );
}

export function SellArmsCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const arms = s?.sellArms ?? [];
  const totalN = arms.reduce((t, a) => t + a.n, 0);
  const smallArms = arms.filter((a) => a.n < 30);

  return (
    <ChartCard
      title="Would take the offer: sell or trade in, by offer arm"
      subtitle={
        s ? (
          <>
            Offer level as % of Dial&Mile’s estimated fair offer · needle = share who would sell or trade in · shaded arc = 95% Wilson interval · n ={" "}
            <span className="num">{fmtInt(totalN)}</span> owners who answered
          </>
        ) : null
      }
      state={stateFor((d) => d.sellArms.every((a) => a.n === 0))}
      {...common}
      height={220}
      className={className}
      priceNote
      notes={
        s?.sellArmsTooFew || s?.sellArmsEarlier ? (
          <>
            {s.sellArmsEarlier ? (
              <p className="text-[11px] leading-4 text-muted">
                <span className="num">{fmtInt(s.sellArmsEarlier)}</span> answers to offers from earlier survey versions (a flat % of the
                price paid) are not shown here.
              </p>
            ) : null}
            {s.sellArmsTooFew ? (
          <p role="note" className="flex items-start gap-1.5 rounded-md border border-maybe/30 bg-maybe/10 px-2.5 py-1.5 text-xs text-maybe">
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Too few to compare: {smallArms.length} arm{smallArms.length === 1 ? " has" : "s have"} fewer than 30 answers (
              {smallArms.map((a) => `${a.arm}%: n=${a.n}`).join(", ")}). Differences between arms are not reliable yet.
            </span>
          </p>
            ) : null}
          </>
        ) : null
      }
      summary={`Gauges of the share of owners who would sell or trade in at each offer arm, with 95% intervals. ${arms
        .map((a) => `${a.arm}%: ${fmtPct(a.rate)} of ${a.n}`)
        .join("; ")}.`}
      table={{
        columns: ["Offer arm", "n", "Sell", "Trade in", "Either", "Not at this price", "Keep", "Accepted", "95% low", "95% high"],
        rows: arms.map((a) => [
          `${a.arm}%`, fmtInt(a.n), fmtInt(a.yes), fmtInt(a.trade), fmtInt(a.either), fmtInt(a.low), fmtInt(a.never), fmtPct(a.rate, 1), fmtPct(a.ciLow, 1), fmtPct(a.ciHigh, 1)]),
      }}
    >
      <ul
        className={cn(
          "grid gap-x-2 gap-y-5 pt-1",
          arms.length <= 3 ? "grid-cols-3" : "grid-cols-[repeat(auto-fit,minmax(96px,1fr))]",
        )}
      >
        {arms.map((a) => (
          <li key={a.arm} className="group relative min-w-0 text-center">
            <ArmGauge arm={a} />
            <div className="num -mt-3 text-lg font-semibold leading-6 text-fg">{fmtPct(a.rate, 1)}</div>
            <div className="mt-1 text-xs text-fg">Offer at {a.arm}% of fair</div>
            <div className="num text-[11px] leading-4 text-muted">
              n = {fmtInt(a.n)} · {fmtInt(a.accepted)} accept
            </div>
            <div className="num text-[11px] leading-4 text-muted">
              95%: {a.ciLow === null ? "—" : `${fmtPct(a.ciLow)}–${fmtPct(a.ciHigh)}`}
            </div>
            <div className="absolute bottom-full left-1/2 z-20 mb-1 hidden -translate-x-1/2 group-hover:block">
              <TooltipBox
                title={`Offer at ${a.arm}% of the estimated fair offer`}
                rows={[
                  { key: "r", color: VIZ.s1, label: "would sell or trade in", value: fmtPct(a.rate, 1) },
                  { key: "ci", label: "95% interval", value: a.ciLow === null ? "—" : `${fmtPct(a.ciLow)}–${fmtPct(a.ciHigh)}` },
                  { key: "n", label: "answered", value: fmtInt(a.n) },
                ]}
                footer={`Sell ${a.yes} · Trade in ${a.trade} · Either ${a.either} · Not at this price ${a.low} · Keep ${a.never}`}
              />
            </div>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
