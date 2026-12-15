"use client";

import type { ReactNode } from "react";
import { Info, RotateCcw, TriangleAlert } from "lucide-react";
import type { AnswerItem, ResponseDetail } from "@/lib/analytics/types";
import { Sheet } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardData } from "@/lib/dashboard/use-dashboard-data";
import { useReveal } from "@/lib/dashboard/use-reveal";
import { fmtDateTimeFull, fmtDuration, fmtRupees } from "@/lib/dashboard/format";
import { PRICE_NOTE } from "../charts/chart-theme";
import { FlagChips } from "./FlagChips";
import { MaskedValue, RevealButton } from "./ContactReveal";

function answerTone(a: string): "yes" | "maybe" | "no" | "neutral" {
  const v = a.toLowerCase();
  if (v.startsWith("yes") || v.startsWith("definitely") || v.startsWith("probably")) return "yes";
  if (v.startsWith("maybe")) return "maybe";
  if (v.startsWith("no")) return "no";
  return "neutral";
}

function groupBySteps(answers: AnswerItem[]) {
  const groups: { stepId: string; stepTitle: string; items: AnswerItem[] }[] = [];
  for (const a of answers) {
    let g = groups.find((x) => x.stepId === a.stepId);
    if (!g) {
      g = { stepId: a.stepId, stepTitle: a.stepTitle, items: [] };
      groups.push(g);
    }
    g.items.push(a);
  }
  return groups;
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="truncate text-sm text-fg">{children}</dd>
    </div>
  );
}

function DetailBody({ d }: { d: ResponseDetail }) {
  const rv = useReveal();
  const shown = rv.isRevealed(d.id);
  const real = rv.contactFor(d.id);
  const hasContact = Boolean(d.contactName || d.contactEmail || d.whatsapp);
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        <Meta label="Received">{fmtDateTimeFull(d.receivedAt)}</Meta>
        <Meta label="Time to complete">
          <span className="num">{fmtDuration(d.durationSec)}</span>
        </Meta>
        <Meta label="Source · design">
          {d.src} · {d.design}
        </Meta>
        <Meta label="Device">{d.device ?? "—"}</Meta>
        <Meta label="Survey version">{d.surveyVersion}</Meta>
        <Meta label="Arms (sell / buy)">
          <span className="num">
            {d.sellPct ?? "—"}% / {d.buyPct ?? "—"}%
          </span>
        </Meta>
        {d.sellOffer !== null ? (
          <Meta label="Sell offer shown">
            <span className="num">{fmtRupees(d.sellOffer)}</span>
          </Meta>
        ) : null}
        <div className="col-span-2 sm:col-span-3">
          <dt className="text-[11px] text-muted">Quality</dt>
          <dd className="mt-0.5">
            <FlagChips flags={d.flags} isDemo={d.isDemo} />
          </dd>
        </div>
      </dl>

      <section aria-labelledby="drawer-contact" className="rounded-xl border border-line bg-tint/[0.02] p-3">
        <h3 id="drawer-contact" className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
          Consent and contact details
        </h3>
        <dl className="mb-3 grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-[11px] text-muted">Name</dt>
            <dd className="break-words">
              <MaskedValue masked={d.contactName} revealed={real?.name} isRevealed={shown} />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted">Email</dt>
            <dd className="break-all">
              <MaskedValue masked={d.contactEmail} revealed={real?.email} isRevealed={shown} />
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[11px] text-muted">WhatsApp</dt>
            <dd>
              <MaskedValue masked={d.whatsapp} revealed={real?.whatsapp} isRevealed={shown} className="num" />
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {hasContact ? (
            <RevealButton
              isRevealed={shown}
              pending={rv.isPending(d.id)}
              error={rv.errorFor(d.id)}
              onReveal={() => void rv.reveal(d.id)}
              onHide={() => rv.hide(d.id)}
            />
          ) : null}
          <span className="text-xs text-muted">
            {d.consent ? `Consented ${fmtDateTimeFull(d.consentAt)}` : "No consent given"}
          </span>
        </div>
      </section>

      {groupBySteps(d.answers).map((g) => (
        <section key={g.stepId} aria-labelledby={`step-${g.stepId}`}>
          <h3 id={`step-${g.stepId}`} className="mb-2 text-xs font-semibold uppercase tracking-wide text-gold">
            {g.stepTitle}
          </h3>
          <dl className="divide-y divide-line rounded-xl border border-line">
            {g.items.map((a) => (
              <div key={a.questionId} className="grid gap-1 px-3 py-2.5 sm:grid-cols-[1fr_1fr] sm:gap-4">
                <dt className="text-xs text-muted">{a.question}</dt>
                <dd className={a.answer === "—" ? "text-sm text-muted" : "text-sm text-fg"}>{a.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      {d.buyTest.length ? (
        <section aria-labelledby="drawer-buy">
          <h3 id="drawer-buy" className="mb-2 text-xs font-semibold uppercase tracking-wide text-gold">
            Buy test
          </h3>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint/[0.03] text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Watch
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    New
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    Shown at
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium">
                    Answer
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.buyTest.map((b) => (
                  <tr key={b.watchId} className="border-t border-line">
                    <th scope="row" className="px-3 py-2 font-normal text-fg">
                      {b.watchName}
                    </th>
                    <td className="num whitespace-nowrap px-3 py-2 text-right text-muted">{fmtRupees(b.newPrice)}</td>
                    <td className="num whitespace-nowrap px-3 py-2 text-right text-fg">{fmtRupees(b.usedPrice)}</td>
                    <td className="px-3 py-2">
                      <Badge tone={answerTone(b.answer)}>{b.answer}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[11px] text-muted">
            <Info className="mt-px size-3.5 shrink-0 text-gold" aria-hidden="true" />
            {PRICE_NOTE}
          </p>
        </section>
      ) : null}
    </div>
  );
}

export function ResponseDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const detail = useDashboardData<ResponseDetail>(id ? `/api/dashboard/responses/${encodeURIComponent(id)}` : null);
  const d = detail.data && !detail.isStale ? detail.data : null;

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Response"
      description={d ? `${fmtDateTimeFull(d.receivedAt)} · ${d.src} · design ${d.design}` : "Loading…"}
    >
      {detail.isBlockingError ? (
        <div role="alert" className="flex flex-col items-center gap-3 py-12 text-center">
          <TriangleAlert className="size-5 text-maybe" aria-hidden="true" />
          <p className="text-sm text-fg">Couldn’t load this response.</p>
          <p className="text-xs text-muted">{detail.error?.message}</p>
          <Button size="sm" onClick={detail.retry}>
            <RotateCcw aria-hidden="true" /> Retry
          </Button>
        </div>
      ) : d ? (
        <DetailBody key={d.id} d={d} />
      ) : (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-12 w-full" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
          <span className="sr-only">Loading response</span>
        </div>
      )}
    </Sheet>
  );
}
