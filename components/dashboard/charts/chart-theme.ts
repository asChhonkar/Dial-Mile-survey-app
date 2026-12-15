/**
 * Chart mark colours. Each entry points at a --color-viz-* / text token in
 * app/globals.css (validated with the dataviz palette validator on the dark AND
 * the light card surface), so SVG fills and strokes follow the active theme
 * (<html data-theme>) with no re-render: var() resolves in SVG presentation
 * attributes and in inline styles alike.
 * Rule: marks use these; text always uses text tokens (fg / muted).
 * Chronograph redesign: gold is the primary series, cyan the second.
 */
export const VIZ = {
  s1: "var(--color-viz-1)", // gold: primary / single series (dial arcs, hands, tracks)
  s2: "var(--color-viz-2)", // cyan: second series, owners-only and pace markers
  s2Wash: "var(--color-viz-2-wash)", // faint cyan column behind a solid mark (per-day "started")
  s3: "var(--color-viz-3)", // violet: third series
  yes: "var(--color-viz-yes)",
  maybe: "var(--color-viz-maybe)",
  no: "var(--color-viz-no)",
  surface: "var(--color-viz-surface)", // card surface: used for the 2px gaps/rings
  grid: "var(--color-grid)",
  axis: "var(--color-viz-axis)",
  /** Dial furniture: minute-track ticks (minor / major) and the empty dial ring. */
  tickMinor: "var(--color-viz-tick-minor)",
  tickMajor: "var(--color-viz-tick-major)",
  track: "var(--color-viz-track)",
  /** Hover band behind a Recharts bar. */
  cursor: "var(--color-viz-cursor)",
  tick: "var(--color-muted)",
  fg: "var(--color-fg)",
} as const;

export const TICK_STYLE = { fill: VIZ.tick, fontSize: 11 } as const;

export const PRICE_NOTE = "New prices checked in India on 15 Dec 2026. Pre-owned prices and offers are tested around estimated market prices (mostly US evidence)";
export const EMPTY_TEXT = "No responses match these filters";
