import { cn } from "@/lib/utils";
import { TooltipBox, type TooltipRow } from "../TooltipBox";
import { ShareDial } from "./Dial";

export interface SubDialItem {
  key: string;
  label: string;
  /** Share 0..1 of the card's base. */
  value: number;
  /** Centre text (the share). */
  display: string;
  /** Small line under the label, e.g. "n = 110". */
  caption: string;
  tooltip: TooltipRow[];
}

/** Even rows: 2 → 2, 3 → 3, 4 → 2×2 on phones / 4 across, 5–6 → 3 across (≥ 96 px per dial at 390 px). */
function gridCols(count: number): string {
  if (count <= 3) return count === 1 ? "grid-cols-1" : count === 2 ? "grid-cols-2" : "grid-cols-3";
  if (count === 4) return "grid-cols-2 sm:grid-cols-4";
  return "grid-cols-3";
}

/**
 * Chronograph sub-dials: one dial per answer, each a share of the same base, so a
 * full turn always means 100%. Labels and n are HTML under the dial (they wrap at
 * 390 px); the value is printed in the centre, so nothing depends on hover.
 */
export function SubDialGrid({ items, size = 84 }: { items: SubDialItem[]; size?: number }) {
  return (
    <ul className={cn("grid gap-x-2 gap-y-5", gridCols(items.length))}>
      {items.map((item) => (
        <li key={item.key} className="group relative flex min-w-0 flex-col items-center text-center">
          <ShareDial value={item.value} size={size} centre={item.display} className="transition-opacity group-hover:opacity-90" />
          <span className="mt-1.5 max-w-full break-words text-xs leading-4 text-fg">{item.label}</span>
          <span className="num mt-0.5 text-[11px] leading-4 text-muted">{item.caption}</span>
          {/* display:none until hover, so an edge dial's tooltip can never widen the page at 390 px. */}
          <div className="absolute bottom-full left-1/2 z-20 mb-1 hidden -translate-x-1/2 group-hover:block">
            <TooltipBox title={item.label} rows={item.tooltip} />
          </div>
        </li>
      ))}
    </ul>
  );
}
