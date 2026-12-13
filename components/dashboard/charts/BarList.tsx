import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { TooltipBox, type TooltipRow } from "./TooltipBox";

export interface BarSegment {
  value: number; // drives bar length (same unit across the list)
  display: string; // end label: one number
  color: string;
  series?: string;
}

export interface BarListItem {
  key: string;
  label: string;
  bars: BarSegment[]; // 1 = simple bars, 2 = paired series
  tooltip: TooltipRow[];
  badge?: ReactNode;
}

/**
 * Horizontal ranked bars in plain HTML: long survey labels wrap instead of being
 * clipped, and the layout works at 390 px. Bars grow from one baseline, 4px
 * rounded data-end, ≤ 10 px thick; hover shows the exact n / base.
 */
export function BarList({
  items,
  max,
  tooltipTitle,
  twoColumns,
}: {
  items: BarListItem[];
  max?: number;
  tooltipTitle?: (i: BarListItem) => ReactNode;
  /** Flow into two columns on wide screens (long lists). */
  twoColumns?: boolean;
}) {
  const scale = max ?? Math.max(1e-9, ...items.flatMap((i) => i.bars.map((b) => b.value)));
  return (
    <ul className={cn("grid gap-y-2.5", twoColumns && "lg:grid-cols-2 lg:gap-x-10")}>
      {items.map((item) => (
        <li key={item.key} className="group relative">
          <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2 text-fg">
              <span className="min-w-0 break-words">{item.label}</span>
              {item.badge}
            </span>
            {item.bars.length === 1 ? <span className="num shrink-0 text-fg">{item.bars[0].display}</span> : null}
          </div>
          <div className="space-y-[2px]">
            {item.bars.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <div className="h-2.5 min-w-0 flex-1 rounded-r-[4px] bg-white/[0.04]">
                  <div
                    className="h-full rounded-r-[4px] transition-opacity group-hover:opacity-85"
                    style={{ width: `${Math.max(0, Math.min(1, b.value / scale)) * 100}%`, background: b.color }}
                  />
                </div>
                {item.bars.length > 1 ? <span className="num w-10 shrink-0 text-right text-[11px] text-fg">{b.display}</span> : null}
              </div>
            ))}
          </div>
          <div
            className={cn(
              "invisible absolute bottom-full left-1/3 z-20 mb-1 opacity-0 transition-opacity duration-150",
              "group-hover:visible group-hover:opacity-100",
            )}
          >
            <TooltipBox title={tooltipTitle ? tooltipTitle(item) : item.label} rows={item.tooltip} />
          </div>
        </li>
      ))}
    </ul>
  );
}
