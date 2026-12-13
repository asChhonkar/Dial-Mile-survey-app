"use client";

import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { DayPoint } from "@/lib/analytics/types";
import { fmtDay, fmtInt } from "@/lib/dashboard/format";
import { ChartCard } from "./ChartCard";
import { Legend, TooltipBox } from "./TooltipBox";
import { TICK_STYLE, VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

const HEIGHT = 240;

function DayTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  const p = payload[0]?.payload as DayPoint | undefined;
  if (!p) return null;
  return (
    <TooltipBox
      title={fmtDay(String(label))}
      rows={[
        { key: "c", color: VIZ.s1, label: "completed", value: fmtInt(p.completed) },
        { key: "s", color: VIZ.s2, label: "started", value: fmtInt(p.started) },
      ]}
    />
  );
}

export function PerDayCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const data = s?.perDay ?? [];
  const totalCompleted = data.reduce((a, d) => a + d.completed, 0);
  const peak = data.reduce<DayPoint | null>((m, d) => (!m || d.completed > m.completed ? d : m), null);

  return (
    <ChartCard
      title="Responses per day"
      subtitle={
        s ? (
          <>
            Completed vs started, IST days · <span className="num">{fmtInt(totalCompleted)}</span> completed over{" "}
            <span className="num">{data.length}</span> days
          </>
        ) : null
      }
      state={stateFor((d) => d.perDay.length === 0 || d.perDay.every((p) => p.completed === 0 && p.started === 0))}
      {...common}
      height={HEIGHT + 28}
      className={className}
      summary={
        peak
          ? `Line chart of completed and started responses per day from ${fmtDay(data[0].day)} to ${fmtDay(data[data.length - 1].day)}. Busiest day ${fmtDay(peak.day)} with ${peak.completed} completed.`
          : undefined
      }
      table={{
        columns: ["Day", "Completed", "Started"],
        rows: data.map((d) => [fmtDay(d.day), fmtInt(d.completed), fmtInt(d.started)]),
      }}
    >
      <Legend
        kind="line"
        items={[
          { label: "Completed", color: VIZ.s1 },
          { label: "Started", color: VIZ.s2 },
        ]}
      />
      <LineChart
        responsive
        accessibilityLayer={false}
        style={{ width: "100%", height: HEIGHT }}
        data={data}
        margin={{ top: 8, right: 12, bottom: 0, left: -12 }}
      >
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <XAxis
          dataKey="day"
          tickFormatter={fmtDay}
          tick={TICK_STYLE}
          tickLine={false}
          axisLine={{ stroke: VIZ.axis }}
          minTickGap={24}
        />
        <YAxis allowDecimals={false} tick={TICK_STYLE} tickLine={false} axisLine={false} width={44} />
        <Tooltip content={DayTooltip} cursor={{ stroke: VIZ.axis, strokeWidth: 1 }} isAnimationActive={false} />
        <Line
          type="monotone"
          dataKey="started"
          stroke={VIZ.s2}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, stroke: VIZ.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
        <Line
          type="monotone"
          dataKey="completed"
          stroke={VIZ.s1}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, stroke: VIZ.surface, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartCard>
  );
}
