import type { CSSProperties, ReactNode } from "react";
import type { NiceScale } from "@/lib/dashboard/chart-geometry";
import { clamp01 } from "@/lib/dashboard/chart-geometry";
import { cn } from "@/lib/utils";
import { TooltipBox, type TooltipRow } from "../TooltipBox";
import { VIZ } from "../chart-theme";

export interface TrackSegment {
  value: number; // same unit as the scale
  display: string; // printed value
  color: string;
  series?: string;
}

export interface TrackListItem {
  key: string;
  label: string;
  tracks: TrackSegment[]; // 1 = single series, 2 = paired (owned vs wanted)
  tooltip: TooltipRow[];
  badge?: ReactNode;
}

/** Minute-track ticks: a short tick per minor step, a full-height tick per major step, and a closing tick at the end. */
function ticks(scale: NiceScale, minor: string, major: string): CSSProperties {
  const minorCount = scale.majors * scale.minorPerMajor;
  return {
    backgroundImage: [
      `linear-gradient(to right, ${major} 1px, transparent 1px)`,
      `linear-gradient(to left, ${major} 1px, transparent 1px)`,
      `linear-gradient(to right, ${minor} 1px, transparent 1px)`,
    ].join(","),
    backgroundSize: [`calc(100% / ${scale.majors}) 100%`, "100% 100%", `calc(100% / ${minorCount}) 45%`].join(","),
    backgroundRepeat: "repeat-x, no-repeat, repeat-x",
    backgroundPosition: "left bottom, right bottom, left bottom",
  };
}

/** The labelled ruler printed once above the list: 0 … max, at the major ticks. */
function Ruler({ scale, format }: { scale: NiceScale; format: (v: number) => string }) {
  return (
    <div aria-hidden="true" className="relative mb-1 h-4 text-[10px] text-muted">
      {Array.from({ length: scale.majors + 1 }, (_, i) => {
        const left = (i / scale.majors) * 100;
        return (
          <span
            key={i}
            className={cn("num absolute top-0", i === 0 ? "" : i === scale.majors ? "-translate-x-full" : "-translate-x-1/2")}
            style={{ left: `${left}%` }}
          >
            {format(i * scale.step)}
          </span>
        );
      })}
    </div>
  );
}

function Track({ seg, scale }: { seg: TrackSegment; scale: NiceScale }) {
  const pct = clamp01(seg.value / scale.max) * 100;
  return (
    <div className="relative h-3 min-w-0 flex-1">
      {/* Engraved scale */}
      <div className="absolute inset-0" style={ticks(scale, VIZ.tickMinor, VIZ.tickMajor)} />
      {/* Same ticks in the series colour, revealed up to the value */}
      <div
        className="absolute inset-0 opacity-70"
        style={{ ...ticks(scale, seg.color, seg.color), clipPath: `inset(0 ${100 - pct}% 0 0)` }}
      />
      {/* Baseline fill with a 4px rounded data end, plus the "hand" marking the exact value */}
      <div className="absolute bottom-0 left-0 h-[3px] w-full rounded-full bg-tint/[0.05] light:bg-tint/[0.08]" />
      {pct > 0 ? (
        <>
          <div className="absolute bottom-0 left-0 h-[3px] rounded-r-[4px]" style={{ width: `${pct}%`, background: seg.color }} />
          <div className="absolute -top-0.5 bottom-0 w-0.5 -translate-x-1/2 rounded-full" style={{ left: `${pct}%`, background: seg.color }} />
        </>
      ) : null}
    </div>
  );
}

/**
 * Chronograph minute-track list for long or paired lists (8–12 rows, long labels).
 * Position on a common 0-based scale, so it stays exact; the printed value and
 * the hover card carry n and the base.
 */
export function TrackList({
  items,
  scale,
  format,
  tooltipTitle,
  twoColumns,
}: {
  items: TrackListItem[];
  scale: NiceScale;
  format: (v: number) => string;
  tooltipTitle?: (i: TrackListItem) => ReactNode;
  /** Flow into two columns on wide screens (long lists). */
  twoColumns?: boolean;
}) {
  const paired = items.some((i) => i.tracks.length > 1);
  return (
    <div className={cn(twoColumns && "lg:grid lg:grid-cols-2 lg:gap-x-10")}>
      {(twoColumns ? [0, 1] : [0]).map((col) => (
        <div key={col} className={cn(col === 1 && "hidden lg:block")}>
          <div className={cn(paired && "pr-12")}>
            <Ruler scale={scale} format={format} />
          </div>
        </div>
      ))}
      <ul className={cn("grid gap-y-3", twoColumns && "lg:col-span-2 lg:grid-cols-2 lg:gap-x-10")}>
        {items.map((item) => (
          <li key={item.key} className="group relative">
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-fg">
                <span className="min-w-0 break-words">{item.label}</span>
                {item.badge}
              </span>
              {!paired ? <span className="num shrink-0 text-fg">{item.tracks[0]?.display}</span> : null}
            </div>
            <div className="space-y-1">
              {item.tracks.map((t, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Track seg={t} scale={scale} />
                  {paired ? <span className="num w-10 shrink-0 text-right text-[11px] text-fg">{t.display}</span> : null}
                </div>
              ))}
            </div>
            <div className="absolute bottom-full left-1/3 z-20 mb-1 hidden group-hover:block">
              <TooltipBox title={tooltipTitle ? tooltipTitle(item) : item.label} rows={item.tooltip} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
