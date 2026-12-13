/**
 * URL <-> DashboardFilters (LOCAL-BUILD-PLAN.md §7.3, §8.1).
 * Pure functions, safe on server and client. The URL query is the source of
 * truth so a view can be bookmarked and survives page navigation.
 */
import type { DashboardFilters, DemoMode } from "@/lib/analytics/types";

export const FILTER_KEYS = ["from", "to", "src", "design", "demo"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export const DEFAULT_FILTERS: DashboardFilters = { demo: "include" };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEMO_MODES: readonly DemoMode[] = ["include", "exclude", "only"];

interface ReadableParams {
  get(name: string): string | null;
}

// Same rules as the API (lib/analytics/filters.ts), so the filter bar never
// shows a filter as active that the server ignores.
const SRC_RE = /^[\w-]{1,40}$/;
const DESIGN_RE = /^[A-E]$/;

function cleanDate(v: string | null): string | undefined {
  const t = v?.trim();
  if (!t || !DATE_RE.test(t)) return undefined;
  const d = new Date(`${t}T00:00:00Z`);
  // Rejects impossible dates such as 2026-02-30 (JS would roll them to March).
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : undefined;
}

function cleanMatch(v: string | null, re: RegExp): string | undefined {
  const t = v?.trim();
  return t && re.test(t) ? t : undefined;
}

/** Read filters from URL search params, ignoring bad values (the API does the same). */
export function parseFilters(params: ReadableParams): DashboardFilters {
  const demoRaw = params.get("demo")?.trim() ?? null;
  const demo = DEMO_MODES.includes(demoRaw as DemoMode) ? (demoRaw as DemoMode) : "include";
  const out: DashboardFilters = { demo };
  const from = cleanDate(params.get("from"));
  const to = cleanDate(params.get("to"));
  const src = cleanMatch(params.get("src"), SRC_RE);
  const design = cleanMatch(params.get("design"), DESIGN_RE);
  if (from) out.from = from;
  if (to) out.to = to;
  if (src) out.src = src;
  if (design) out.design = design;
  return out;
}

/** Filters -> query string without "?" (defaults omitted so URLs stay short). */
export function filtersToQuery(f: DashboardFilters): string {
  const p = new URLSearchParams();
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.src) p.set("src", f.src);
  if (f.design) p.set("design", f.design);
  if (f.demo && f.demo !== "include") p.set("demo", f.demo);
  return p.toString();
}

/** Append extra params (page, q, …) to a filter query. Empty values are dropped. */
export function withParams(
  base: string,
  f: DashboardFilters,
  extra: Record<string, string | number | undefined | null> = {},
): string {
  const p = new URLSearchParams(filtersToQuery(f));
  for (const [k, v] of Object.entries(extra)) {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  }
  const qs = p.toString();
  return qs ? `${base}?${qs}` : base;
}

export function hasActiveFilters(f: DashboardFilters): boolean {
  return Boolean(f.from || f.to || f.src || f.design || f.demo !== "include");
}

// ---------------- Date presets (IST calendar days) ----------------

export type DatePreset = "today" | "7d" | "30d" | "all";

export const DATE_PRESETS: { id: DatePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "all", label: "All" },
];

const IST_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's IST date as YYYY-MM-DD. */
export function istToday(now: Date = new Date()): string {
  return IST_DAY.format(now);
}

/** Shift a YYYY-MM-DD date by n days (calendar arithmetic, timezone-free). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function presetRange(preset: DatePreset, now: Date = new Date()): { from?: string; to?: string } {
  const today = istToday(now);
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "all":
      return {};
  }
}

/** Which preset (if any) the current from/to matches; null means a custom range. */
export function activePreset(f: DashboardFilters, now: Date = new Date()): DatePreset | null {
  for (const { id } of DATE_PRESETS) {
    const r = presetRange(id, now);
    if (r.from === f.from && r.to === f.to) return id;
  }
  return null;
}
