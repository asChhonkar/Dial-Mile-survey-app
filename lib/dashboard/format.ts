/**
 * Display formatting for the dashboard. Rates arrive as fractions 0..1 or null
 * (lib/analytics/types.ts); null renders as an em dash, never as 0.
 */
import type { SellAnswer } from "@/lib/analytics/types";

const INT = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const DASH = "—";

/** 1234567 -> "12,34,567" (Indian grouping). */
export function fmtInt(n: number | null | undefined): string {
  return n === null || n === undefined || !Number.isFinite(n) ? DASH : INT.format(n);
}

/** 0.4567 -> "45.7%" (digits = 1) or "46%" (digits = 0). */
export function fmtPct(frac: number | null | undefined, digits = 0): string {
  if (frac === null || frac === undefined || !Number.isFinite(frac)) return DASH;
  return `${(frac * 100).toFixed(digits)}%`;
}

/** 250000 -> "₹2,50,000". */
export function fmtRupees(n: number | null | undefined): string {
  return n === null || n === undefined || !Number.isFinite(n) ? DASH : `₹${INT.format(n)}`;
}

/** 250000 -> "₹2.5L", 15000000 -> "₹1.5Cr", 45000 -> "₹45k" (compact axis labels). */
export function fmtRupeesCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return DASH;
  const trim = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, ""));
  if (n >= 1e7) return `₹${trim(n / 1e7)}Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)}L`;
  if (n >= 1e3) return `₹${trim(n / 1e3)}k`;
  return `₹${n}`;
}

/** 312 -> "5m 12s"; 45 -> "45s". */
export function fmtDuration(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec)) return DASH;
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r ? `${m}m ${r}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** "N min ago" style relative time. `now` is passed in so render stays pure. */
export function timeAgo(iso: string | null | undefined, now: number): string {
  if (!iso) return "never";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return DASH;
  const diff = Math.max(0, now - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const DATE_TIME_FULL = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** ISO -> "13 Dec, 14:05" in IST. */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? DASH : DATE_TIME.format(d);
}

/** ISO -> "13 Dec 2026, 14:05:09" in IST. */
export function fmtDateTimeFull(iso: string | null | undefined): string {
  if (!iso) return DASH;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? DASH : `${DATE_TIME_FULL.format(d)} IST`;
}

const DAY_SHORT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** "2026-12-13" -> "13 Dec" (the string is already an IST calendar day). */
export function fmtDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : DAY_SHORT.format(d);
}

export const SELL_ANSWER_LABEL: Record<SellAnswer, string> = {
  yes: "Would sell",
  trade: "Would trade in",
  either: "Sell or trade in",
  low: "Not at this price",
  never: "Would keep it",
};
