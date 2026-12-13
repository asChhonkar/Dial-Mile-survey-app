"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import type { FunnelStep } from "@/lib/analytics/types";
import { arcPath, clamp01, polar } from "@/lib/dashboard/chart-geometry";
import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { ChartCard } from "../charts/ChartCard";
import { TooltipBox } from "../charts/TooltipBox";
import { VIZ } from "../charts/chart-theme";
import { useSummaryView } from "../charts/use-summary-view";

/** Ring sweep for 100% of sessions: three quarters of a turn, leaving the top-left quadrant for labels. */
const SWEEP = 270;
const W = 352;
const CX = 210;
const CY = 124;
const R_OUTER = 108;
const RING = 8;

function ringRadii(count: number): number[] {
  const gap = Math.min(14, (R_OUTER - 26) / Math.max(1, count - 1));
  return Array.from({ length: count }, (_, i) => R_OUTER - i * gap);
}

/** Concentric bezel rings, outermost = first step. Each ring's sweep is its share of everyone who started. */
function RingFunnel({ steps, start }: { steps: FunnelStep[]; start: number }) {
  const [active, setActive] = useState<string | null>(null);
  const radii = ringRadii(steps.length);
  const height = CY + R_OUTER + 30;
  const hovered = steps.find((st) => st.step === active);
  const scaleR = R_OUTER + RING / 2 + 6;

  return (
    <div className="relative" onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${W} ${height}`} className="mx-auto block h-auto w-full max-w-[440px]" aria-hidden="true" focusable="false">
        {/* Bezel scale: a tick at each quarter of the sweep, labelled in % of start. */}
        {[0, 0.25, 0.5, 0.75, 1].map((q) => {
          const [x0, y0] = polar(CX, CY, scaleR, q * SWEEP);
          const [x1, y1] = polar(CX, CY, scaleR + 5, q * SWEEP);
          return <line key={q} x1={x0} y1={y0} x2={x1} y2={y1} stroke={VIZ.tickMajor} strokeWidth={1.2} />;
        })}
        {[0.25, 0.5, 0.75, 1].map((q) => {
          const [x, y] = polar(CX, CY, scaleR + 9, q * SWEEP);
          const anchor = x > CX + 4 ? "start" : x < CX - 4 ? "end" : "middle";
          return (
            <text key={q} x={x} y={y + (y > CY + 4 ? 9 : 3.5)} fontSize={10} fill={VIZ.tick} textAnchor={anchor} className="num">
              {fmtPct(q)}
            </text>
          );
        })}

        {steps.map((st, i) => {
          const r = radii[i];
          const v = clamp01(start > 0 ? st.sessions / start : 0);
          const dim = active !== null && active !== st.step;
          return (
            <g key={st.step} style={{ opacity: dim ? 0.45 : 1, transition: "opacity 150ms" }}>
              <path d={arcPath(CX, CY, r, 0, SWEEP)} fill="none" stroke={VIZ.track} strokeWidth={RING} />
              {v > 0 ? (
                <path
                  d={arcPath(CX, CY, r, 0, Math.max(v * SWEEP, 1.5))}
                  fill="none"
                  stroke={st.ownersOnly ? VIZ.s2 : VIZ.s1}
                  strokeWidth={RING}
                  strokeLinecap={st.ownersOnly ? "butt" : "round"}
                  strokeDasharray={st.ownersOnly ? "3 2.5" : undefined}
                  className="animate-dash-fade"
                />
              ) : null}
              {/* Wider invisible hit target along the whole ring. */}
              <path
                d={arcPath(CX, CY, r, 0, SWEEP)}
                fill="none"
                stroke="transparent"
                strokeWidth={RING + 6}
                pointerEvents="stroke"
                onMouseEnter={() => setActive(st.step)}
              />
              <text x={CX - 8} y={CY - r + 4} fontSize={11} textAnchor="end" fill={VIZ.fg} onMouseEnter={() => setActive(st.step)}>
                {st.label}
                <tspan fill={VIZ.tick} className="num">
                  {"  "}
                  {fmtInt(st.sessions)} · {fmtPct(st.pctOfStart)}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
      {hovered ? (
        <div className="pointer-events-none absolute right-0 top-0 z-20">
          <TooltipBox
            title={hovered.label}
            rows={[
              { key: "s", color: hovered.ownersOnly ? VIZ.s2 : VIZ.s1, label: "sessions", value: fmtInt(hovered.sessions) },
              { key: "p", label: "of start", value: fmtPct(hovered.pctOfStart, 1) },
            ]}
            footer={hovered.ownersOnly ? "Shown only to watch owners" : undefined}
          />
        </div>
      ) : null}
    </div>
  );
}

export function FunnelCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const steps = [...(s?.funnel ?? [])].sort((a, b) => a.order - b.order);
  const start = steps[0]?.sessions ?? 0;
  const ownersOnly = steps.filter((st) => st.ownersOnly);
  const last = steps[steps.length - 1];

  return (
    <ChartCard
      title="Funnel by step"
      subtitle={
        s ? (
          <>
            Sessions reaching each step · <span className="num">{fmtInt(start)}</span> started · ring sweep = % of start (¾ turn =
            100%)
          </>
        ) : null
      }
      state={stateFor((d) => d.funnel.every((st) => st.sessions === 0))}
      {...common}
      height={280}
      className={className}
      notes={
        <>
          {ownersOnly.length ? (
            <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted">
              <Info className="mt-px size-3.5 shrink-0 text-cyan" aria-hidden="true" />
              Dashed cyan ring: “{ownersOnly.map((st) => st.label).join("”, “")}” is shown only to watch owners, so a lower count there
              is expected, not drop-off.
            </p>
          ) : null}
          <p className="text-[11px] leading-4 text-muted">
            Outer rings are longer than inner rings at the same %: compare the sweep angle or the printed numbers, not ring length.
          </p>
        </>
      }
      summary={
        last ? `Funnel from ${fmtInt(start)} started sessions to ${fmtInt(last.sessions)} at “${last.label}” (${fmtPct(last.pctOfStart)} of start).` : undefined
      }
      table={{
        columns: ["Step", "Sessions", "% of start", "Owners only"],
        rows: steps.map((st) => [st.label, fmtInt(st.sessions), fmtPct(st.pctOfStart, 1), st.ownersOnly ? "Yes" : "No"]),
      }}
    >
      <RingFunnel steps={steps} start={start} />
    </ChartCard>
  );
}
