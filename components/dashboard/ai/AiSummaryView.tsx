"use client";

import type { ReactNode } from "react";
import { CircleQuestionMark, Lightbulb, ListChecks, ShieldExclamationPoint, TriangleExclamationPoint } from "lucide-react";
import type { AiFinding, AiSummaryRecord, Confidence } from "@/lib/analytics/types";
import { describeFilters, formatWhen } from "./ai-utils";

/** Shared read-only rendering of one stored AI summary (used by the panel and the history page). */

const CONFIDENCE_STYLE: Record<Confidence, string> = {
  high: "border-yes/40 bg-yes/10 text-yes",
  medium: "border-cyan/40 bg-cyan/10 text-cyan",
  low: "border-maybe/40 bg-maybe/10 text-maybe",
};

export function MockBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-gold/50 bg-gold/10 px-2 py-0.5 text-xs font-medium text-gold">
      Mock summary
    </span>
  );
}

export function ConfidenceBadge({ level }: { level: Confidence }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium ${CONFIDENCE_STYLE[level]}`}
    >
      {level === "high" ? "High" : level === "medium" ? "Medium" : "Low"} confidence
    </span>
  );
}

function FindingCard({ f }: { f: AiFinding }) {
  return (
    <li className="rounded-xl border border-line bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-fg">{f.title}</h4>
        <ConfidenceBadge level={f.confidence} />
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted">{f.explanation}</p>
      {f.evidence.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Evidence">
          {f.evidence.map((e, i) => (
            <li key={i} className="num rounded-md border border-line bg-ink-800 px-2 py-1 text-xs text-fg">
              {e}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function BulletSection({
  title,
  items,
  icon,
}: {
  title: string;
  items: string[];
  icon: ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
        {icon}
        {title}
      </h4>
      <ul className="mt-2 space-y-1.5">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed text-fg">
            <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted" />
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AiSummaryView({ summary, showMeta = true }: { summary: AiSummaryRecord; showMeta?: boolean }) {
  const out = summary.output;
  return (
    <div className="space-y-5">
      {showMeta && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {summary.status === "mock" && <MockBadge />}
          {summary.status === "error" && (
            <span className="inline-flex items-center rounded-full border border-no/50 bg-no/10 px-2 py-0.5 font-medium text-no">
              Error
            </span>
          )}
          <span>{formatWhen(summary.createdAt)}</span>
          <span aria-hidden>·</span>
          <span>{describeFilters(summary.filters)}</span>
          {summary.model && (
            <>
              <span aria-hidden>·</span>
              <span className="num">{summary.model}</span>
            </>
          )}
        </div>
      )}

      {summary.status === "error" && (
        <div role="alert" className="flex gap-2 rounded-xl border border-no/40 bg-no/10 p-3 text-sm text-fg">
          <TriangleExclamationPoint aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-no" />
          <span>{summary.error ?? "The summary could not be generated."}</span>
        </div>
      )}

      {out && (
        <>
          <p className="text-lg font-semibold leading-snug text-fg">{out.headline}</p>

          {out.findings.length > 0 && (
            <section>
              <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                <Lightbulb aria-hidden className="h-3.5 w-3.5 text-gold" />
                Findings
              </h4>
              <ol className="mt-2 grid gap-3">
                {out.findings.map((f, i) => (
                  <FindingCard key={i} f={f} />
                ))}
              </ol>
            </section>
          )}

          <div className="grid gap-5 md:grid-cols-3">
            <BulletSection
              title="Caveats"
              items={out.caveats}
              icon={<ShieldExclamationPoint aria-hidden className="h-3.5 w-3.5 text-maybe" />}
            />
            <BulletSection
              title="Next actions"
              items={out.next_actions}
              icon={<ListChecks aria-hidden className="h-3.5 w-3.5 text-cyan" />}
            />
            <BulletSection
              title="Questions to investigate"
              items={out.questions_to_investigate}
              icon={<CircleQuestionMark aria-hidden className="h-3.5 w-3.5 text-cyan" />}
            />
          </div>
        </>
      )}
    </div>
  );
}
