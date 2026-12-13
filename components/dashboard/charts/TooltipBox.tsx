import type { ReactNode } from "react";

export interface TooltipRow {
  key: string;
  color?: string; // short line-key in the series colour
  label: string;
  value: ReactNode;
}

/** Tooltip body shared by Recharts and HTML charts: values lead, labels follow. */
export function TooltipBox({ title, rows, footer }: { title: ReactNode; rows: TooltipRow[]; footer?: ReactNode }) {
  return (
    <div className="pointer-events-none min-w-36 max-w-64 rounded-lg border border-line-strong bg-ink-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1 font-medium text-fg">{title}</div>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            {r.color ? <span aria-hidden="true" className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: r.color }} /> : null}
            <span className="num font-semibold text-fg">{r.value}</span>
            <span className="truncate text-muted">{r.label}</span>
          </li>
        ))}
      </ul>
      {footer ? <div className="mt-1 border-t border-line pt-1 text-muted">{footer}</div> : null}
    </div>
  );
}

/** Legend row: a swatch mirrors the mark (rect for bars, line for lines); text stays in text colour. */
export function Legend({ items, kind = "rect" }: { items: { label: string; color: string }[]; kind?: "rect" | "line" }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={kind === "line" ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-[3px]"}
            style={{ background: i.color }}
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
