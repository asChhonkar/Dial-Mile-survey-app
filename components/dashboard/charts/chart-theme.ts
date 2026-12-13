/**
 * Chart mark colours. Mirrors the --color-viz-* tokens in app/globals.css
 * (validated with the dataviz palette validator on the dark card surface).
 * Recharts paints SVG attributes, so it gets hex values here.
 * Rule: marks use these; text always uses text tokens (fg / muted).
 */
export const VIZ = {
  s1: "#14b0cc", // cyan: primary / single series
  s2: "#b8962e", // gold: second series
  s3: "#8b7cf6", // violet: third series
  yes: "#10b981",
  maybe: "#c4960b",
  no: "#e5484d",
  surface: "#111217", // card surface (glass over ink-950): used for the 2px gaps/rings
  grid: "rgba(255,255,255,0.07)",
  axis: "rgba(255,255,255,0.16)",
  tick: "#9aa3b2", // = --color-muted
  fg: "#e6e8ee", // = --color-fg
} as const;

export const TICK_STYLE = { fill: VIZ.tick, fontSize: 11 } as const;

export const PLACEHOLDER_NOTE = "Watch prices and price arms are placeholders (SURVEY-SPEC §7)";
export const EMPTY_TEXT = "No responses match these filters";
