/**
 * Pure geometry for the chronograph-style dashboard charts (dials, bezels,
 * gauges, minute-track scales). Angles are in degrees, 0° = 12 o'clock,
 * increasing clockwise, like a watch hand.
 */

export function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

export function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

/** Two decimals is sub-pixel at any size we draw; "-0" prints as "0". */
function n2(v: number): string {
  const r = Math.round(v * 100) / 100;
  return String(Object.is(r, -0) ? 0 : r);
}

/** SVG path for a clockwise arc from startDeg to endDeg. A full turn is drawn as two half arcs. */
export function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const sweep = endDeg - startDeg;
  if (!(sweep > 0)) return "";
  const pt = (deg: number) => {
    const [x, y] = polar(cx, cy, r, deg);
    return `${n2(x)},${n2(y)}`;
  };
  if (sweep >= 360) {
    return `M${pt(startDeg)} A${r},${r} 0 1 1 ${pt(startDeg + 180)} A${r},${r} 0 1 1 ${pt(startDeg)}`;
  }
  return `M${pt(startDeg)} A${r},${r} 0 ${sweep > 180 ? 1 : 0} 1 ${pt(endDeg)}`;
}

/** `count` equal divisions of a sweep: count + 1 angles, or `count` on a closed circle (360° = 0°). */
export function tickAngles(startDeg: number, sweepDeg: number, count: number, opts: { closed?: boolean } = {}): number[] {
  const last = opts.closed ? count - 1 : count;
  return Array.from({ length: Math.max(0, last + 1) }, (_, i) => startDeg + (sweepDeg * i) / count);
}

export interface NiceScale {
  /** Scale top (0 is always the bottom: no truncated axes). */
  max: number;
  /** Labelled (major) step. */
  step: number;
  majors: number;
  /** Fine minute-track ticks per major step. */
  minorPerMajor: number;
}

const FRACTION_STEPS = [0.01, 0.02, 0.05, 0.1, 0.25, 0.5, 1];

/**
 * A round scale 0..max with at most 5 labelled steps that still contains `maxValue`.
 * Shares (fraction: true) never go past 100%; counts use 1-2-5 steps.
 */
export function niceScale(maxValue: number, { fraction }: { fraction: boolean }): NiceScale {
  if (!(maxValue > 0) || !Number.isFinite(maxValue)) {
    return fraction ? { max: 1, step: 0.25, majors: 4, minorPerMajor: 5 } : { max: 1, step: 1, majors: 1, minorPerMajor: 1 };
  }
  const v = fraction ? Math.min(1, maxValue) : maxValue;
  const fits = (step: number) => Math.max(1, Math.ceil(v / step - 1e-9)) <= 5;

  let step: number;
  if (fraction) {
    step = FRACTION_STEPS.find(fits) ?? 1;
  } else {
    step = 1;
    for (let k = 0; !fits(step); k++) step = [1, 2, 5][(k + 1) % 3] * 10 ** Math.floor((k + 1) / 3);
  }
  const majors = Math.max(1, Math.ceil(v / step - 1e-9));
  const max = Math.round(majors * step * 1e6) / 1e6;

  let minorPerMajor = 5;
  if (!fraction) {
    const lead = Math.round(step / 10 ** Math.floor(Math.log10(step)));
    if (lead === 1) minorPerMajor = step >= 10 ? 5 : 1;
    else if (lead === 2) minorPerMajor = step >= 10 ? 4 : 2;
  }
  return { max: fraction ? Math.min(1, max) : max, step, majors, minorPerMajor };
}
