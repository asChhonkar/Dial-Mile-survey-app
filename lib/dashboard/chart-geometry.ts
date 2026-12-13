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

// ---------------- day columns (responses per day) ----------------

export interface ColumnLayout {
  /** Horizontal slot per day, px. */
  band: number;
  /** Back ("started") column width, px: capped at 24, with a 2px surface gap to its neighbours when there is room. */
  outer: number;
  /** Front ("completed") column width, px: about half the back column, at least 1px. */
  inner: number;
}

/** Column widths for `count` day slots across `width` px. */
export function columnLayout(count: number, width: number): ColumnLayout {
  if (!(count > 0) || !(width > 0)) return { band: 0, outer: 0, inner: 0 };
  const band = width / count;
  const gap = band >= 4 ? 2 : 0;
  const outer = Math.max(1, Math.min(24, band - gap));
  const inner = Math.max(1, Math.round(outer * 0.5));
  return { band, outer, inner: Math.min(inner, outer) };
}

/** 0 = Sunday … 6 = Saturday for an ISO "YYYY-MM-DD" day (calendar date, no time zone shift). */
export function weekday(day: string): number {
  const t = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(t) ? -1 : new Date(t).getUTCDay();
}

/**
 * Which day indexes get a labelled (major) tick on the minute-track axis.
 * Short ranges label every day that fits; longer ranges label Mondays, thinned to
 * every 2nd/4th/… Monday so labels stay at least `minGap` px apart.
 */
export function dayLabelIndexes(days: readonly string[], width: number, minGap = 56): number[] {
  const n = days.length;
  if (n === 0 || !(width > 0)) return [];
  const band = width / n;
  if (band >= minGap) return days.map((_, i) => i);
  const mondays = days.flatMap((d, i) => (weekday(d) === 1 ? [i] : []));
  if (mondays.length === 0) return [0];
  let every = 1;
  while (band * 7 * every < minGap) every *= 2;
  return mondays.filter((_, k) => k % every === 0);
}

// ---------------- day bins (long ranges) ----------------

export type BinSize = 1 | 7 | 28;

export interface DayBin {
  /** First and last day actually in the bin (the first and last bins can be partial). */
  start: string;
  end: string;
  days: number;
  completed: number;
  started: number;
}

/**
 * Smallest bin (day, week, 4 weeks) that keeps each column slot at least `minBand` px wide,
 * so the back column never thins out behind the front one on long ranges.
 */
export function chooseBinSize(count: number, width: number, minBand = 8): BinSize {
  if (!(count > 0) || !(width > 0)) return 1;
  for (const size of [1, 7] as const) if (width / Math.ceil(count / size) >= minBand) return size;
  return 28;
}

const DAY_MS = 86_400_000;
const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Sums continuous days into Monday-anchored weeks (7) or blocks of four such weeks (28). Size 1 keeps days. */
export function binDays(points: readonly { day: string; completed: number; started: number }[], size: BinSize): DayBin[] {
  if (size === 1) return points.map((p) => ({ start: p.day, end: p.day, days: 1, completed: p.completed, started: p.started }));
  if (points.length === 0) return [];
  const weekStart = (day: string) => dayMs(day) - ((weekday(day) + 6) % 7) * DAY_MS;
  const first = weekStart(points[0].day);
  const bins = new Map<number, DayBin>();
  for (const p of points) {
    const key = Math.floor((weekStart(p.day) - first) / (size * DAY_MS));
    const b = bins.get(key);
    if (!b) bins.set(key, { start: p.day, end: p.day, days: 1, completed: p.completed, started: p.started });
    else {
      b.end = p.day;
      b.days += 1;
      b.completed += p.completed;
      b.started += p.started;
    }
  }
  return [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b);
}

/** Every k-th index from 0, with k the smallest step that keeps labels at least `minGap` px apart. */
export function labelEvery(count: number, width: number, minGap = 56): number[] {
  if (!(count > 0) || !(width > 0)) return [];
  const step = Math.max(1, Math.ceil(minGap / (width / count)));
  return Array.from({ length: Math.ceil(count / step) }, (_, k) => k * step);
}
