"use client";

import { CircleAlert, CircleCheck, TrendingUp } from "lucide-react";
import type { GoalTracker as Goal } from "@/lib/analytics/types";
import { Badge } from "@/components/ui/badge";
import { arcPath, clamp01, polar } from "@/lib/dashboard/chart-geometry";
import { fmtDay, fmtInt } from "@/lib/dashboard/format";
import { ChartCard } from "../charts/ChartCard";
import { MinuteTrack } from "../charts/dial/Dial";
import { VIZ } from "../charts/chart-theme";
import { useSummaryView } from "../charts/use-summary-view";

function paceStatus(g: Goal) {
  if (g.completed >= g.expectedByTodayHigh) return { tone: "yes" as const, label: "Ahead of pace", icon: <TrendingUp className="size-3" aria-hidden="true" /> };
  if (g.completed >= g.expectedByTodayLow) return { tone: "yes" as const, label: "On pace", icon: <CircleCheck className="size-3" aria-hidden="true" /> };
  return { tone: "maybe" as const, label: "Behind pace", icon: <CircleAlert className="size-3" aria-hidden="true" /> };
}

/** Bezel runs 0 at 7:30 to the target at 4:30 (270°). */
const START = -135;
const SWEEP = 270;
const CX = 80;
const CY = 78;

/** Watch-bezel goal gauge: gold arc = completed, cyan outer arc = where you should be today, cyan tick = its low end. */
function GoalBezel({ g }: { g: Goal }) {
  const ang = (v: number) => START + SWEEP * clamp01(g.target > 0 ? v / g.target : 0);
  const [px0, py0] = polar(CX, CY, 47, ang(g.expectedByTodayLow));
  const [px1, py1] = polar(CX, CY, 62, ang(g.expectedByTodayLow));
  const labels = [0, 0.5, 1].map((q) => {
    const [x, y] = polar(CX, CY, 71, START + SWEEP * q);
    return { q, x, y };
  });
  return (
    <svg viewBox="0 0 160 142" className="block h-auto w-full" aria-hidden="true" focusable="false">
      <MinuteTrack cx={CX} cy={CY} r={54} len={4} majorBoost={3} startDeg={START} sweepDeg={SWEEP} divisions={20} majorEvery={5} />
      {labels.map(({ q, x, y }) => (
        <text key={q} x={x} y={y + (q === 0.5 ? -1 : 9)} fontSize={8} fill={VIZ.tick} textAnchor="middle" className="num">
          {fmtInt(Math.round(g.target * q))}
        </text>
      ))}
      <path d={arcPath(CX, CY, 42, START, START + SWEEP)} fill="none" stroke={VIZ.track} strokeWidth={8} />
      {/* Pace band: where you should be today for the 800–1,000-in-30-days target. */}
      <path
        d={arcPath(CX, CY, 49, ang(g.expectedByTodayLow), ang(g.expectedByTodayHigh))}
        fill="none"
        stroke={VIZ.s2}
        strokeOpacity={0.6}
        strokeWidth={3}
      />
      {g.completed > 0 ? (
        <path
          d={arcPath(CX, CY, 42, START, Math.max(ang(g.completed), START + 1.5))}
          fill="none"
          stroke={VIZ.s1}
          strokeWidth={8}
          strokeLinecap="round"
          className="animate-dash-fade"
        />
      ) : null}
      <line x1={px0} y1={py0} x2={px1} y2={py1} stroke={VIZ.s2} strokeWidth={1.6} strokeLinecap="round" />
    </svg>
  );
}

export function GoalTracker({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const g = s?.goal;
  const status = g ? paceStatus(g) : null;
  const day = g ? Math.min(g.daysElapsed, g.windowDays) : 0;

  return (
    <ChartCard
      title={`Goal: ${fmtInt(g?.target ?? 1000)} responses`}
      subtitle={
        g?.firstDay ? (
          <>
            Pace target {fmtInt(g.paceLow)}–{fmtInt(g.paceHigh)} in {g.windowDays} days · started {fmtDay(g.firstDay)}
          </>
        ) : null
      }
      state={stateFor((d) => !d.goal.firstDay)}
      {...common}
      height={120}
      className={className}
      summary={
        g
          ? `${fmtInt(g.completed)} of ${fmtInt(g.target)} completed responses. Day ${day} of ${g.windowDays}. To be on pace you need ${fmtInt(Math.round(g.expectedByTodayLow))} to ${fmtInt(Math.round(g.expectedByTodayHigh))} by today. ${status?.label}. Projected at ${g.windowDays} days: ${g.projectedAt30 === null ? "unknown" : fmtInt(Math.round(g.projectedAt30))}.`
          : undefined
      }
    >
      {g ? (
        <div>
          <div
            role="progressbar"
            aria-label="Progress to goal"
            aria-valuemin={0}
            aria-valuemax={g.target}
            aria-valuenow={g.completed}
            className="relative mx-auto w-full max-w-[230px]"
          >
            <GoalBezel g={g} />
            <div className="absolute inset-x-0 top-[55%] -translate-y-1/2 text-center">
              <div className="num text-3xl font-semibold leading-9 text-fg">{fmtInt(g.completed)}</div>
              <div className="text-xs text-muted">
                of <span className="num">{fmtInt(g.target)}</span>
              </div>
            </div>
          </div>
          {status ? (
            <div className="-mt-1 flex justify-center">
              <Badge tone={status.tone}>
                {status.icon}
                {status.label}
              </Badge>
            </div>
          ) : null}

          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-muted">Day</dt>
              <dd className="num text-fg">
                {day} of {g.windowDays}
                {g.daysElapsed > g.windowDays ? <span className="text-muted"> (window passed)</span> : null}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <span aria-hidden="true" className="inline-block h-2 w-3 rounded-sm bg-viz-2/60" /> Needed by today
              </dt>
              <dd className="num text-fg">
                {fmtInt(Math.round(g.expectedByTodayLow))}–{fmtInt(Math.round(g.expectedByTodayHigh))}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Projected at {g.windowDays} days</dt>
              <dd className="num text-fg">{g.projectedAt30 === null ? "—" : fmtInt(Math.round(g.projectedAt30))}</dd>
            </div>
          </dl>
        </div>
      ) : null}
    </ChartCard>
  );
}
