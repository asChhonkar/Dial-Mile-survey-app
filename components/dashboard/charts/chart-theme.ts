/**
 * Chart mark colours. Mirrors the --color-viz-* tokens in app/globals.css
 * (validated with the dataviz palette validator on the dark card surface).
 * Recharts and the SVG dials paint SVG attributes, so they get hex values here.
 * Rule: marks use these; text always uses text tokens (fg / muted).
 * Chronograph redesign: gold is the primary series, cyan the second.
 */
export const VIZ = {
  s1: "#b8962e", // gold: primary / single series (dial arcs, hands, tracks)
  s2: "#14b0cc", // cyan: second series, owners-only and pace markers
  s3: "#8b7cf6", // violet: third series
  yes: "#10b981",
  maybe: "#c4960b",
  no: "#e5484d",
  surface: "#111217", // card surface (glass over ink-950): used for the 2px gaps/rings
  grid: "rgba(255,255,255,0.07)",
  axis: "rgba(255,255,255,0.16)",
  /** Dial furniture: minute-track ticks (minor / major) and the empty dial ring. */
  tickMinor: "rgba(255,255,255,0.10)",
  tickMajor: "rgba(255,255,255,0.24)",
  track: "rgba(255,255,255,0.06)",
  tick: "#9aa3b2", // = --color-muted
  fg: "#e6e8ee", // = --color-fg
} as const;

export const TICK_STYLE = { fill: VIZ.tick, fontSize: 11 } as const;

export const PLACEHOLDER_NOTE = "Watch prices and price arms are placeholders (SURVEY-SPEC §7)";
export const EMPTY_TEXT = "No responses match these filters";
