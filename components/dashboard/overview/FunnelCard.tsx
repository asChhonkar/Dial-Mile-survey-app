"use client";

import { Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { ChartCard } from "../charts/ChartCard";
import { BarList } from "../charts/BarList";
import { VIZ } from "../charts/chart-theme";
import { useSummaryView } from "../charts/use-summary-view";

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
            Sessions reaching each step · <span className="num">{fmtInt(start)}</span> started
          </>
        ) : null
      }
      state={stateFor((d) => d.funnel.every((st) => st.sessions === 0))}
      {...common}
      height={260}
      className={className}
      notes={
        ownersOnly.length ? (
          <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted">
            <Info className="mt-px size-3.5 shrink-0 text-cyan" aria-hidden="true" />
            “{ownersOnly.map((st) => st.label).join("”, “")}” is shown only to watch owners, so a lower count there is expected, not
            drop-off.
          </p>
        ) : null
      }
      summary={
        last ? `Funnel from ${fmtInt(start)} started sessions to ${fmtInt(last.sessions)} at “${last.label}” (${fmtPct(last.pctOfStart)} of start).` : undefined
      }
      table={{
        columns: ["Step", "Sessions", "% of start", "Owners only"],
        rows: steps.map((st) => [st.label, fmtInt(st.sessions), fmtPct(st.pctOfStart, 1), st.ownersOnly ? "Yes" : "No"]),
      }}
    >
      <BarList
        max={Math.max(1, start, ...steps.map((st) => st.sessions))}
        items={steps.map((st) => ({
          key: st.step,
          label: st.label,
          badge: st.ownersOnly ? <Badge tone="cyan">Owners only</Badge> : undefined,
          bars: [{ value: st.sessions, display: fmtPct(st.pctOfStart), color: VIZ.s1 }],
          tooltip: [
            { key: "s", label: "sessions", value: fmtInt(st.sessions) },
            { key: "p", label: "of start", value: fmtPct(st.pctOfStart, 1) },
          ],
        }))}
      />
    </ChartCard>
  );
}
