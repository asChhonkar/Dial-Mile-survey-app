"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info, TriangleAlert } from "lucide-react";
import type { DayPoint, SignalCheck } from "@/lib/analytics/types";
import {
  binDays,
  chooseBinSize,
  columnLayout,
  dayLabelIndexes,
  labelEvery,
  niceScale,
  type BinSize,
  type DayBin,
} from "@/lib/dashboard/chart-geometry";
import { fmtDay, fmtInt, fmtPct } from "@/lib/dashboard/format";
import { ChartCard } from "./ChartCard";
import { TooltipBox } from "./TooltipBox";
import { VIZ } from "./chart-theme";
import { useSummaryView } from "./use-summary-view";

/** Total drawing height: top room for the peak label, the plot, and the minute-track axis band. */
const HEIGHT = 240;
const PAD_TOP = 18;
const AXIS_BAND = 26;
const LEFT = 34; // y-scale labels
const RIGHT = 6;
const LABEL_HALF = 18;
/** Share of completed responses without any progress signal at which the card warns. A judgement call, not a standard. */
const SIGNAL_WARN_SHARE = 0.1;

const BIN_TEXT: Record<BinSize, { totals: string | null; partial: string; axis: string }> = {
  1: { totals: null, partial: "Today so far", axis: "today" },
  7: { totals: "Weekly totals", partial: "This week so far", axis: "this week" },
  28: { totals: "4-week totals", partial: "This period so far", axis: "to date" },
};

/** Width of the element, tracked with a ResizeObserver (0 until first measured). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Column path with a 4px rounded data end (top), square at the baseline. */
function columnPath(x: number, y: number, w: number, h: number): string {
  const r = Math.max(0, Math.min(4, w / 2, h));
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

function binTitle(b: DayBin): string {
  return b.start === b.end ? fmtDay(b.start) : `${fmtDay(b.start)} – ${fmtDay(b.end)}`;
}

function LegendRow({ totals, partial }: { totals: string | null; partial: string | null }) {
  return (
    <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="h-3 w-1.5 rounded-t-[2px]" style={{ background: VIZ.s1 }} />
        Completed
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="relative h-3 w-3" style={{ background: "rgba(20,176,204,0.16)" }}>
          <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: VIZ.s2 }} />
        </span>
        Started
      </li>
      {partial ? (
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-3 w-3"
            style={{
              background: `repeating-linear-gradient(45deg, ${VIZ.s1} 0 2px, transparent 2px 4px)`,
            }}
          />
          {partial} (still counting)
        </li>
      ) : null}
      {totals ? <li className="ml-auto text-[11px]">{totals}</li> : null}
    </ul>
  );
}

/**
 * Chronograph day columns. Each day: a faint cyan "started" column topped by a cyan
 * hand at its value, and a narrower solid gold "completed" column in front.
 * Both share one 0-based axis. They are overlaid, not stacked: a session is dated
 * "started" on its first step and "completed" on the day it submitted, so a day
 * can show more completed than started.
 *
 * Long ranges are summed into weeks (or four-week blocks) so columns never get too
 * thin to show both series. The current, unfinished day (or week) is hatched.
 * Hover with a mouse, or tap on a touch screen, to read a column's values.
 */
function DayColumns({ data, today }: { data: DayPoint[]; today: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const pointerType = useRef<string>("mouse");
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const hatchStarted = `hs${uid}`;
  const hatchCompleted = `hc${uid}`;

  // Tapping anywhere outside the chart closes the open tooltip (touch has no "mouse leave").
  useEffect(() => {
    if (active === null) return;
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [active, ref]);

  const plotW = Math.max(0, width - LEFT - RIGHT);
  const plotH = HEIGHT - PAD_TOP - AXIS_BAND;
  const base = PAD_TOP + plotH;
  const size = chooseBinSize(data.length, plotW);
  const bins = binDays(data, size);
  const text = BIN_TEXT[size];
  const lastIdx = bins.length - 1;
  /** The last column is still counting when it contains today. */
  const partial = lastIdx >= 0 && bins[lastIdx].end === today;

  const max = bins.reduce((m, b) => Math.max(m, b.completed, b.started), 0);
  const scale = niceScale(max, { fraction: false });
  const y = (v: number) => base - (Math.max(0, v) / scale.max) * plotH;
  const { band, outer, inner } = columnLayout(bins.length, plotW);
  const cx = (i: number) => LEFT + (i + 0.5) * band;
  const labelIdx = size === 1 ? dayLabelIndexes(bins.map((b) => b.start), plotW) : labelEvery(bins.length, plotW);
  // The unfinished column always gets its own label; drop a date label that would collide with it.
  const partialLabelRoom = text.axis.length * 6.5 + LABEL_HALF + 8; // its own width (11px text) + half a date label + a gap
  const labelled = new Set(labelIdx.filter((i) => !partial || (i !== lastIdx && cx(lastIdx) - cx(i) >= partialLabelRoom)));
  const peakIdx = bins.reduce((m, b, i) => (b.completed > (bins[m]?.completed ?? -1) ? i : m), 0);
  const peak = bins[peakIdx];
  const minors = scale.majors * scale.minorPerMajor;
  const safeActive = active !== null && active < bins.length ? active : null;
  const hovered = safeActive !== null ? bins[safeActive] : undefined;
  const tipLeft = safeActive !== null && cx(safeActive) > width / 2;
  const anchorFor = (x: number) => (x + LABEL_HALF > width ? "end" : x - LABEL_HALF < LEFT - 10 ? "start" : "middle");

  return (
    <div ref={ref} className="relative min-w-0">
      <LegendRow totals={text.totals} partial={partial ? text.partial : null} />
      <div
        className="relative"
        style={{ height: HEIGHT }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActive(null);
        }}
      >
        {width > 0 ? (
          <svg width={width} height={HEIGHT} className="block" aria-hidden="true" focusable="false">
            <defs>
              {/* Hatching for the unfinished day: same hues, striped, so it never reads as a final value. */}
              <pattern id={hatchStarted} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={5} height={5} fill={VIZ.s2} opacity={0.06} />
                <line x1={0} y1={0} x2={0} y2={5} stroke={VIZ.s2} strokeWidth={1.5} opacity={0.45} />
              </pattern>
              <pattern id={hatchCompleted} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width={4} height={4} fill={VIZ.surface} />
                <line x1={1} y1={0} x2={1} y2={4} stroke={VIZ.s1} strokeWidth={2} />
              </pattern>
            </defs>

            {/* Recessive grid: a hairline at each labelled step. */}
            {Array.from({ length: scale.majors + 1 }, (_, k) => {
              const v = k * scale.step;
              return (
                <g key={`g${k}`}>
                  {k > 0 ? <line x1={LEFT} x2={LEFT + plotW} y1={y(v)} y2={y(v)} stroke={VIZ.grid} /> : null}
                  <text x={LEFT - 8} y={y(v) + 3.5} fontSize={11} fill={VIZ.tick} textAnchor="end" className="num">
                    {fmtInt(v)}
                  </text>
                </g>
              );
            })}
            {/* Minute-track y scale: short ticks per minor step, long per major. */}
            {Array.from({ length: minors + 1 }, (_, k) => {
              const major = k % scale.minorPerMajor === 0;
              const yy = base - (k / minors) * plotH;
              return <line key={`t${k}`} x1={LEFT - (major ? 5 : 3)} x2={LEFT} y1={yy} y2={yy} stroke={major ? VIZ.tickMajor : VIZ.tickMinor} />;
            })}

            {/* Columns */}
            {bins.map((b, i) => {
              const dim = safeActive !== null && safeActive !== i;
              const sTop = y(b.started);
              const cTop = y(b.completed);
              const open = partial && i === lastIdx;
              return (
                <g
                  key={b.start}
                  data-col={open ? "partial" : "full"}
                  style={{ opacity: dim ? 0.4 : 1, transition: "opacity 150ms" }}
                  className="animate-dash-fade"
                >
                  {b.started > 0 ? (
                    <>
                      <rect
                        x={cx(i) - outer / 2}
                        y={sTop}
                        width={outer}
                        height={base - sTop}
                        fill={open ? `url(#${hatchStarted})` : VIZ.s2}
                        opacity={open ? 1 : 0.16}
                      />
                      <line
                        x1={cx(i) - outer / 2}
                        x2={cx(i) + outer / 2}
                        y1={sTop + 1}
                        y2={sTop + 1}
                        stroke={VIZ.s2}
                        strokeWidth={2}
                        strokeDasharray={open ? "3 2" : undefined}
                      />
                    </>
                  ) : null}
                  {b.completed > 0 ? (
                    <path
                      d={columnPath(cx(i) - inner / 2, cTop, inner, base - cTop)}
                      fill={open ? `url(#${hatchCompleted})` : VIZ.s1}
                    />
                  ) : null}
                </g>
              );
            })}

            {/* Selective direct label: the busiest column only. */}
            {peak && peak.completed > 0 ? (
              <text
                x={Math.min(Math.max(cx(peakIdx), LEFT + 14), LEFT + plotW - 14)}
                y={Math.min(y(peak.completed), y(peak.started)) - 6}
                fontSize={11}
                fill={VIZ.fg}
                textAnchor="middle"
                className="num"
              >
                {fmtInt(peak.completed)}
              </text>
            ) : null}

            {/* Minute-track day axis: a tick per column, a long labelled tick at each labelled one. */}
            <line x1={LEFT} x2={LEFT + plotW} y1={base + 0.5} y2={base + 0.5} stroke={VIZ.axis} />
            {bins.map((b, i) => {
              const open = partial && i === lastIdx;
              const major = open || labelled.has(i);
              if (!major && band < 3) return null;
              return (
                <g key={`x${b.start}`}>
                  <line x1={cx(i)} x2={cx(i)} y1={base + 1} y2={base + (major ? 7 : 4)} stroke={major ? VIZ.tickMajor : VIZ.tickMinor} />
                  {major ? (
                    <text x={cx(i)} y={base + 19} fontSize={11} fill={open ? VIZ.fg : VIZ.tick} textAnchor={anchorFor(cx(i))}>
                      {open ? text.axis : fmtDay(b.start)}
                    </text>
                  ) : null}
                </g>
              );
            })}

            {/* Hit targets: the full column slot, so thin columns are still easy to hover or tap. */}
            {bins.map((b, i) => (
              <rect
                key={`h${b.start}`}
                data-hit={i}
                x={LEFT + i * band}
                y={PAD_TOP}
                width={band}
                height={plotH + AXIS_BAND}
                fill="transparent"
                onPointerDown={(e) => {
                  pointerType.current = e.pointerType;
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setActive(i);
                }}
                onClick={() => setActive((a) => (pointerType.current !== "mouse" && a === i ? null : i))}
              />
            ))}
          </svg>
        ) : null}
        {hovered && safeActive !== null ? (
          <div
            className="pointer-events-none absolute top-0 z-20"
            style={tipLeft ? { right: width - cx(safeActive) + 10 } : { left: cx(safeActive) + 10 }}
          >
            <TooltipBox
              title={binTitle(hovered)}
              rows={[
                { key: "c", color: VIZ.s1, label: "completed", value: fmtInt(hovered.completed) },
                { key: "s", color: VIZ.s2, label: "started", value: fmtInt(hovered.started) },
              ]}
              footer={
                partial && safeActive === lastIdx
                  ? `${text.partial}: still counting.`
                  : hovered.completed > hovered.started
                    ? "More completed than started: some sessions began earlier."
                    : undefined
              }
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SignalLine({ check }: { check: SignalCheck }) {
  if (check.completed === 0) return null;
  const warn = (check.share ?? 0) >= SIGNAL_WARN_SHARE;
  const Icon = warn ? TriangleAlert : Info;
  return (
    <p className="flex items-start gap-1.5 text-[11px] leading-4 text-muted" data-signal={warn ? "warn" : "ok"}>
      <Icon className={`mt-px size-3.5 shrink-0 ${warn ? "text-maybe" : "text-cyan"}`} aria-hidden="true" />
      <span>
        Signal check: <span className="num text-fg">{fmtInt(check.withoutProgress)}</span> of{" "}
        <span className="num">{fmtInt(check.completed)}</span> completed responses (
        <span className="num">{fmtPct(check.share, 1)}</span>) arrived with no progress signal.{" "}
        {warn
          ? "That is high: the same loss hides abandoned sessions, so started is undercounted and completion looks better than it is."
          : "The same loss can hide abandoned sessions, so read started as a minimum."}
      </span>
    </p>
  );
}

export function PerDayCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const data = s?.perDay ?? [];
  const today = s?.today ?? "";
  const totalCompleted = data.reduce((a, d) => a + d.completed, 0);
  const totalStarted = data.reduce((a, d) => a + d.started, 0);
  const peak = data.reduce<DayPoint | null>((m, d) => (!m || d.completed > m.completed ? d : m), null);
  const endsToday = data.length > 0 && data[data.length - 1].day === today;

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
      notes={
        totalCompleted + totalStarted === 0 || !s ? null : (
          <>
            <p className="text-[11px] leading-4 text-muted">
              A session counts as started on the day of its first step and as completed on the day it was submitted, so a day
              can show more completed than started. Don’t read one day’s pair as a completion rate: use the Completion tile.
              The number above one column is the busiest count.
            </p>
            <SignalLine check={s.signalCheck} />
          </>
        )
      }
      summary={
        peak
          ? `Column chart of completed and started responses per day from ${fmtDay(data[0].day)} to ${fmtDay(data[data.length - 1].day)}. Busiest day ${fmtDay(peak.day)} with ${peak.completed} completed.${endsToday ? " The last day is today and is still counting." : ""}`
          : undefined
      }
      table={{
        columns: ["Day", "Completed", "Started"],
        rows: data.map((d) => [d.day === today ? `${fmtDay(d.day)} (today so far)` : fmtDay(d.day), fmtInt(d.completed), fmtInt(d.started)]),
      }}
    >
      <DayColumns data={data} today={today} />
    </ChartCard>
  );
}
