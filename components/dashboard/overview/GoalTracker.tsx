"use client";

import { CircleAlert, CircleCheck, TrendingUp } from "lucide-react";
import type { GoalTracker as Goal } from "@/lib/analytics/types";
import { Badge } from "@/components/ui/badge";
import { fmtDay, fmtInt } from "@/lib/dashboard/format";
import { ChartCard } from "../charts/ChartCard";
import { useSummaryView } from "../charts/use-summary-view";

function paceStatus(g: Goal) {
  if (g.completed >= g.expectedByTodayHigh) return { tone: "yes" as const, label: "Ahead of pace", icon: <TrendingUp className="size-3" aria-hidden="true" /> };
  if (g.completed >= g.expectedByTodayLow) return { tone: "yes" as const, label: "On pace", icon: <CircleCheck className="size-3" aria-hidden="true" /> };
  return { tone: "maybe" as const, label: "Behind pace", icon: <CircleAlert className="size-3" aria-hidden="true" /> };
}

export function GoalTracker({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const g = s?.goal;
  const pct = (v: number) => `${Math.max(0, Math.min(1, g && g.target > 0 ? v / g.target : 0)) * 100}%`;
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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="num text-3xl font-semibold text-fg">{fmtInt(g.completed)}</span>
              <span className="ml-1.5 text-sm text-muted">
                of <span className="num">{fmtInt(g.target)}</span>
              </span>
            </div>
            {status ? (
              <Badge tone={status.tone}>
                {status.icon}
                {status.label}
              </Badge>
            ) : null}
          </div>

          <div
            role="progressbar"
            aria-label="Progress to goal"
            aria-valuemin={0}
            aria-valuemax={g.target}
            aria-valuenow={g.completed}
            className="relative mt-4 h-3 overflow-hidden rounded-full bg-white/[0.06]"
          >
            {/* Pace band: where you should be today for 800–1,000 in 30 days. */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 bg-gold/25"
              style={{ left: pct(g.expectedByTodayLow), width: `calc(${pct(g.expectedByTodayHigh)} - ${pct(g.expectedByTodayLow)})` }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-y-0 left-0 origin-left rounded-r-full bg-[var(--color-viz-1)]"
              style={{ width: pct(g.completed) }}
            />
            <div aria-hidden="true" className="absolute inset-y-0 w-0.5 bg-gold" style={{ left: pct(g.expectedByTodayLow) }} />
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-muted">Day</dt>
              <dd className="num text-fg">
                {day} of {g.windowDays}
                {g.daysElapsed > g.windowDays ? <span className="text-muted"> (window passed)</span> : null}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-muted">
                <span aria-hidden="true" className="inline-block h-2 w-3 rounded-sm bg-gold/40" /> Needed by today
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
