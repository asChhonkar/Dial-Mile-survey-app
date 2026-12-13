"use client";

import { useEffect, useRef, useState } from "react";
import { History, X } from "lucide-react";
import type { AiStatus, AiSummaryListResponse, AiSummaryRecord } from "@/lib/analytics/types";
import { AiSummaryView } from "./AiSummaryView";
import { AiKeyframes } from "./AiSummaryPanel";
import { AI_DISCLAIMER, approxCostUsd, describeFilters, fetchAiList, formatUsd, formatWhen } from "./ai-utils";

/**
 * AI page: history of generated summaries (LOCAL-BUILD-PLAN.md §8.1 "AI", §9 cost guard).
 * Approximate cost uses $4 / $20 per million input / output tokens for claude-opus-5-5
 * (claude-api skill table, cached 2026-11-03) and is shown only when tokens were recorded.
 */

const STATUS_STYLE: Record<AiStatus, string> = {
  ok: "border-yes/40 bg-yes/10 text-yes",
  mock: "border-gold/50 bg-gold/10 text-gold",
  error: "border-no/40 bg-no/10 text-no",
};
const STATUS_LABEL: Record<AiStatus, string> = { ok: "OK", mock: "Mock", error: "Error" };

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950";

function StatusChip({ status }: { status: AiStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

function tokens(n: number | null): string {
  return n === null ? "—" : n.toLocaleString("en-IN");
}

export function AiHistory() {
  const [data, setData] = useState<AiSummaryListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const detailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    fetchAiList(ac.signal).then(
      (d) => {
        setData(d);
        setError(null);
        setLoading(false);
      },
      (e: unknown) => {
        if (ac.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Could not load AI summaries.");
        setLoading(false);
      }
    );
    return () => ac.abort();
  }, [reloadKey]);

  const retry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  };

  const select = (id: string) => {
    setSelectedId(id);
    requestAnimationFrame(() => detailRef.current?.focus());
  };

  const selected: AiSummaryRecord | null = data?.summaries.find((s) => s.id === selectedId) ?? null;
  const rows = data?.summaries ?? [];

  return (
    <div className="space-y-6">
      <AiKeyframes />
      <section className="glass overflow-hidden" aria-labelledby="ai-history-title">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2">
            <History aria-hidden className="h-4 w-4 text-gold" />
            <h2 id="ai-history-title" className="text-base font-semibold text-fg">
              AI summary history
            </h2>
          </div>
          {data && (
            <p className="text-xs text-muted">
              Mode: <span className="text-fg">{data.mode}</span>
              {data.mode === "live" && (
                <>
                  {" "}
                  · Model: <span className="num text-fg">{data.model}</span>
                </>
              )}
            </p>
          )}
        </header>

        {loading && (
          <div className="space-y-2 p-5" aria-label="Loading AI summary history">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-ink-800 motion-reduce:animate-none" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="flex flex-wrap items-center gap-3 p-5 text-sm text-fg">
            <span>{error}</span>
            <button
              type="button"
              onClick={retry}
              className={`rounded-lg border border-line-strong px-3 py-1.5 text-sm font-medium text-fg hover:bg-ink-800 ${FOCUS}`}
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && rows.length === 0 && (
          <p className="p-5 text-sm text-muted">
            No summaries yet. Generate one from the AI summary panel on the Overview page.
            {data?.mode === "off" && " (AI summary is off: add ANTHROPIC_API_KEY to survey-app/.env.local and restart.)"}
          </p>
        )}

        {!loading && !error && rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <caption className="sr-only">Generated AI summaries, newest first. Select a row to read it.</caption>
              <thead className="text-xs uppercase tracking-wider text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-5 py-2.5 font-medium">When</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Filters</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Model</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Input tokens</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Output tokens</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Approx. cost</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const cost = approxCostUsd(r);
                  const isSel = r.id === selectedId;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => select(r.id)}
                      className={`cursor-pointer border-b border-line last:border-b-0 transition-colors hover:bg-tint/[0.03] light:hover:bg-tint/[0.05] ${isSel ? "bg-cyan/[0.06]" : ""}`}
                    >
                      <td className="px-5 py-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            select(r.id);
                          }}
                          aria-pressed={isSel}
                          className={`rounded text-left text-fg underline-offset-2 hover:underline ${FOCUS}`}
                        >
                          {formatWhen(r.createdAt)}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-muted">{describeFilters(r.filters)}</td>
                      <td className="num px-3 py-2.5 text-muted">{r.model ?? "—"}</td>
                      <td className="num px-3 py-2.5 text-right text-fg">{tokens(r.inputTokens)}</td>
                      <td className="num px-3 py-2.5 text-right text-fg">{tokens(r.outputTokens)}</td>
                      <td className="num px-3 py-2.5 text-right text-fg">{cost === null ? "—" : formatUsd(cost)}</td>
                      <td className="px-5 py-2.5">
                        <StatusChip status={r.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && !error && rows.length > 0 && (
          <p className="border-t border-line px-5 py-2.5 text-xs text-muted">
            Approx. cost uses $4 / $20 per million input / output tokens for claude-opus-5-5 (Anthropic list price as cached in
            the claude-api skill, 2026-11-03); shown only when tokens were recorded.
          </p>
        )}
      </section>

      {selected && (
        <section
          ref={detailRef}
          tabIndex={-1}
          aria-labelledby="ai-detail-title"
          className={`glass p-5 sm:p-6 ${FOCUS}`}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 id="ai-detail-title" className="text-base font-semibold text-fg">
              Summary detail
            </h3>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close summary detail"
              className={`rounded-lg p-1.5 text-muted hover:bg-ink-800 hover:text-fg ${FOCUS}`}
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>
          <div key={selected.id} className="ai-anim" style={{ animation: "ai-fade-in .4s ease-out both" }}>
            <AiSummaryView summary={selected} />
          </div>
          <p className="mt-5 border-t border-line pt-3 text-xs text-muted">{AI_DISCLAIMER}</p>
        </section>
      )}
    </div>
  );
}
