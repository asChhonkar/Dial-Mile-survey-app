"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import type { AiMode, AiSummaryRecord, DashboardFilters } from "@/lib/analytics/types";
import { AiSummaryView, MockBadge } from "./AiSummaryView";
import { AI_DISCLAIMER, AI_ENDPOINT, fetchAiList, filtersToQuery, timeAgo } from "./ai-utils";

/**
 * Overview "AI summary" panel (LOCAL-BUILD-PLAN.md §8.1, §8.2, §9).
 * Shows the latest stored summary; "Generate summary" POSTs the current filters.
 * Animations use only transform and opacity and stop under prefers-reduced-motion.
 */

const KEYFRAMES = `
@keyframes ai-spin { to { transform: rotate(360deg); } }
@keyframes ai-glow { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes ai-fade-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .ai-anim { animation: none !important; }
}
`;

export function AiKeyframes() {
  return (
    <style href="ai-summary-keyframes" precedence="default">
      {KEYFRAMES}
    </style>
  );
}

type Status =
  | { s: "loading" }
  | { s: "load_error"; message: string }
  | { s: "ready" }
  | { s: "generating" }
  | { s: "gen_error"; message: string };

const BTN =
  "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:cursor-not-allowed disabled:opacity-50";

export function AiSummaryPanel({ filters }: { filters: DashboardFilters }) {
  const [status, setStatus] = useState<Status>({ s: "loading" });
  const [mode, setMode] = useState<AiMode>("off");
  const [model, setModel] = useState<string>("");
  const [latest, setLatest] = useState<AiSummaryRecord | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [fadeKey, setFadeKey] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const ac = new AbortController();
    fetchAiList(ac.signal).then(
      (data) => {
        setMode(data.mode);
        setModel(data.model);
        setLatest(data.summaries[0] ?? null);
        setNow(Date.now());
        setStatus({ s: "ready" });
      },
      (e: unknown) => {
        if (ac.signal.aborted) return;
        setStatus({ s: "load_error", message: e instanceof Error ? e.message : "Could not load AI summaries." });
      }
    );
    return () => ac.abort();
  }, [reloadKey]);

  // Keep "Generated N min ago" fresh.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const retryLoad = () => {
    setStatus({ s: "loading" });
    setReloadKey((k) => k + 1);
  };

  const generate = async () => {
    setStatus({ s: "generating" });
    try {
      const res = await fetch(`${AI_ENDPOINT}?${filtersToQuery(filters)}`, { method: "POST", cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as { error?: string; summary?: AiSummaryRecord };
      if (res.ok && body.summary) {
        setLatest(body.summary);
        setFadeKey((k) => k + 1);
        setNow(Date.now());
        setStatus({ s: "ready" });
        return;
      }
      if (res.status === 409) {
        setMode("off");
        setStatus({ s: "ready" });
        return;
      }
      if (res.status === 429) {
        setStatus({ s: "gen_error", message: "Another summary is being generated right now. Wait a moment, then retry." });
        return;
      }
      if (body.summary) {
        setLatest(body.summary);
        setFadeKey((k) => k + 1);
      }
      setStatus({
        s: "gen_error",
        message: body.error && body.error !== "internal" ? body.error : `The summary could not be generated (HTTP ${res.status}).`,
      });
    } catch {
      setStatus({ s: "gen_error", message: "Could not reach the dashboard server. Check that `npm run dev` is running, then retry." });
    }
  };

  const off = status.s !== "loading" && status.s !== "load_error" && mode === "off";
  const generating = status.s === "generating";
  // In the error state the stored error row is shown by the alert below, not as the "latest summary".
  const shown = latest && !(status.s === "gen_error" && latest.status === "error") ? latest : null;
  const hasGood = latest !== null && latest.status !== "error";

  return (
    <section aria-labelledby="ai-summary-title" aria-busy={generating} className="relative">
      <AiKeyframes />
      <div className="relative overflow-hidden rounded-2xl p-px">
        {/* Animated gradient border while generating (transform + opacity only). */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${generating ? "opacity-100" : "opacity-0"}`}
        >
          <div
            className="ai-anim absolute left-1/2 top-1/2 aspect-square w-[200%] -translate-x-1/2 -translate-y-1/2"
            style={{ animation: generating ? "ai-glow 2.4s ease-in-out infinite" : undefined }}
          >
            <div
              className="ai-anim h-full w-full"
              style={{
                background:
                  "conic-gradient(from 0deg, transparent 0deg, var(--color-cyan) 70deg, transparent 140deg, var(--color-gold) 230deg, transparent 300deg)",
                animation: generating ? "ai-spin 4s linear infinite" : undefined,
              }}
            />
          </div>
        </div>
        {/* Static hairline border when idle. */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-0 rounded-2xl border border-line transition-opacity duration-500 ${generating ? "opacity-0" : "opacity-100"}`}
        />

        <div className="relative rounded-[15px] bg-ink-900 p-5 sm:p-6">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles aria-hidden className="h-4 w-4 text-gold" />
              <h2 id="ai-summary-title" className="text-base font-semibold text-fg">
                AI summary
              </h2>
              {mode === "mock" && !off && <MockBadge />}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {hasGood && latest && !generating && (
                <span className="text-xs text-muted">Generated {timeAgo(latest.createdAt, now)}</span>
              )}
              <button
                type="button"
                onClick={() => void generate()}
                disabled={off || generating || status.s === "loading" || status.s === "load_error"}
                className={`${BTN} bg-gold text-ink-950 hover:bg-gold/90`}
              >
                {generating ? (
                  <LoaderCircle aria-hidden className="ai-anim h-4 w-4" style={{ animation: "ai-spin 1s linear infinite" }} />
                ) : hasGood ? (
                  <RefreshCw aria-hidden className="h-4 w-4" />
                ) : (
                  <Sparkles aria-hidden className="h-4 w-4" />
                )}
                {generating ? "Generating…" : hasGood ? "Regenerate" : "Generate summary"}
              </button>
            </div>
          </header>

          <div className="mt-4" aria-live="polite">
            {status.s === "loading" && (
              <div className="space-y-2" aria-label="Loading AI summary">
                <div className="h-5 w-3/4 animate-pulse rounded bg-ink-800 motion-reduce:animate-none" />
                <div className="h-4 w-full animate-pulse rounded bg-ink-800 motion-reduce:animate-none" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-ink-800 motion-reduce:animate-none" />
              </div>
            )}

            {status.s === "load_error" && (
              <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-fg">
                <span>{status.message}</span>
                <button type="button" onClick={retryLoad} className={`${BTN} border border-line-strong text-fg hover:bg-ink-800`}>
                  Retry
                </button>
              </div>
            )}

            {off && (
              <p className="rounded-xl border border-line bg-ink-800/60 p-3 text-sm text-muted">
                AI summary is off. Add <code className="num text-fg">ANTHROPIC_API_KEY</code> to{" "}
                <code className="num text-fg">survey-app/.env.local</code> and restart.
              </p>
            )}

            {generating && (
              <p className="ai-anim flex items-center gap-2 text-sm text-cyan" style={{ animation: "ai-glow 2.4s ease-in-out infinite" }}>
                <Sparkles aria-hidden className="h-4 w-4" />
                Claude is reading the aggregates…
              </p>
            )}

            {status.s === "gen_error" && (
              <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-no/40 bg-no/10 p-3 text-sm text-fg">
                <span className="min-w-0 flex-1">{status.message}</span>
                <button
                  type="button"
                  onClick={() => void generate()}
                  disabled={off}
                  className={`${BTN} border border-line-strong text-fg hover:bg-ink-800`}
                >
                  Retry
                </button>
              </div>
            )}

            {!generating && status.s !== "loading" && status.s !== "load_error" && !off && !shown && status.s !== "gen_error" && (
              <p className="text-sm text-muted">
                No summary yet. Press <span className="text-fg">Generate summary</span> to have Claude
                {mode === "mock" ? " (mock mode)" : ""} read the aggregates for the current filters
                {model && mode === "live" ? ` using ${model}` : ""}.
              </p>
            )}

            {!generating && shown && (
              <div key={fadeKey} className="ai-anim" style={{ animation: "ai-fade-in .5s ease-out both" }}>
                <AiSummaryView summary={shown} />
              </div>
            )}
          </div>

          <p className="mt-5 border-t border-line pt-3 text-xs text-muted">{AI_DISCLAIMER}</p>
        </div>
      </div>
    </section>
  );
}
