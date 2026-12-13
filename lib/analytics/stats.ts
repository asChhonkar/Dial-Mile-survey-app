/** Small statistics helpers (pure). */

/** z for a two-sided 95% interval. */
export const Z95 = 1.959963984540054;

/**
 * Wilson score interval for a binomial proportion (95% by default).
 * Returns nulls when n = 0.
 */
export function wilson(successes: number, n: number, z: number = Z95): { low: number | null; high: number | null } {
  if (!n || n <= 0) return { low: null, high: null };
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  // Exactly 0 / 1 at the edges (k = 0 / k = n), which floating error otherwise misses.
  return {
    low: successes <= 0 ? 0 : clamp01(centre - half),
    high: successes >= n ? 1 : clamp01(centre + half),
  };
}

function clamp01(x: number): number {
  // Floating error can give -1e-17 / 1.0000000000000002 at the edges.
  return Math.min(1, Math.max(0, x));
}

/** Median of the numbers given (ignores null / non-finite). Null for an empty list. */
export function median(values: readonly (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** n / base as a fraction, or null when base is 0. */
export function ratio(n: number, base: number): number | null {
  return base > 0 ? n / base : null;
}
