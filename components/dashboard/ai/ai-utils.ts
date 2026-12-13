import type { AiSummaryListResponse, AiSummaryRecord, DashboardFilters } from "@/lib/analytics/types";

/** Shared client helpers for the AI summary panel and history (no server imports). */

export const AI_ENDPOINT = "/api/dashboard/ai-summary";

export const AI_DISCLAIMER =
  "Written by Claude from aggregated numbers. Check it against the charts before acting on it.";

/** Same param names as lib/analytics/filters.ts parseFilters. */
export function filtersToQuery(f: DashboardFilters): string {
  const p = new URLSearchParams();
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.src) p.set("src", f.src);
  if (f.design) p.set("design", f.design);
  p.set("demo", f.demo);
  return p.toString();
}

export function describeFilters(f: DashboardFilters): string {
  const parts: string[] = [];
  if (f.from || f.to) parts.push(`${f.from ?? "start"} → ${f.to ?? "today"}`);
  else parts.push("All dates");
  if (f.src) parts.push(`src ${f.src}`);
  if (f.design) parts.push(`design ${f.design}`);
  parts.push(f.demo === "include" ? "demo included" : f.demo === "exclude" ? "demo excluded" : "demo only");
  return parts.join(" · ");
}

export function timeAgo(iso: string, now: number): string {
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
}

/**
 * USD per million input / output tokens (claude-api skill model table, cached 2026-11-03).
 * Used only for an approximate cost; models not listed show no cost.
 */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
};

/** Approximate cost in USD, or null when tokens or a price are missing. */
export function approxCostUsd(r: Pick<AiSummaryRecord, "model" | "inputTokens" | "outputTokens">): number | null {
  if (r.inputTokens === null || r.outputTokens === null || !r.model) return null;
  const price = PRICES[r.model];
  if (!price) return null;
  return (r.inputTokens * price.input + r.outputTokens * price.output) / 1_000_000;
}

export function formatUsd(x: number): string {
  if (x < 0.01) return `≈ $${x.toFixed(4)}`;
  return `≈ $${x.toFixed(2)}`;
}

export async function fetchAiList(signal?: AbortSignal): Promise<AiSummaryListResponse> {
  const res = await fetch(AI_ENDPOINT, { cache: "no-store", signal });
  if (!res.ok) throw new Error(`Could not load AI summaries (HTTP ${res.status}).`);
  return (await res.json()) as AiSummaryListResponse;
}
