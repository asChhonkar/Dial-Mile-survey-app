/**
 * One response → ResponseDetail, with every answer mapped to its question
 * label and option text from survey-data.js (pure; the survey API is passed in).
 */
import { optionLabel, optionValue, type SurveyQuestion, type WatchSurveyApi } from "@/lib/survey-def";
import { brandBucket, flagsFor } from "./aggregate";
import { maskEmail, maskName, maskPhone } from "./mask";
import type { AnswerItem, ResponseDetail, ResponseRow } from "./types";

export const NO_ANSWER = "—";

/** v_responses row plus the timestamps the drawer shows. */
export type DetailRow = ResponseRow & { started_at: string | null; submitted_at: string | null };

/** Types shown elsewhere in the drawer (buy-test rows, contact details) or with no column of their own. */
const SKIP_TYPES = new Set(["pricetest", "phone", "text"]);

function labelOf(q: SurveyQuestion, value: string): string {
  const o = q.options?.find((x) => optionValue(x) === value);
  return o === undefined ? value : optionLabel(o);
}

export function formatAnswer(q: SurveyQuestion, row: Record<string, unknown>, api: WatchSurveyApi): string {
  const v = row[q.id];
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return NO_ANSWER;
  if (Array.isArray(v)) return v.map((x) => labelOf(q, String(x))).join(", ");
  if (q.type === "slider" && q.stops) {
    const idx = q.stops.indexOf(Number(v));
    if (idx < 0) return q.format === "rupees" ? api.formatRupees(Number(v)) : String(v);
    const paidIdx = typeof row.paid === "number" ? api.paidStops.indexOf(row.paid) : -1;
    const session = { answers: paidIdx >= 0 ? { paid: paidIdx } : {} } as unknown as Parameters<WatchSurveyApi["sliderLabel"]>[2];
    return api.sliderLabel(q, idx, session);
  }
  return labelOf(q, String(v));
}

/** Answers keyed by question id, reconstructed from the row, to evaluate showIf. */
function answersFromRow(row: ResponseRow): Record<string, unknown> {
  const a: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) if (v !== null && v !== undefined) a[k] = v;
  if (row.brand !== null) a.brand = brandBucket(row.brand);
  return a;
}

export function buildDetail(
  row: DetailRow,
  api: WatchSurveyApi,
  opts: { dupIds: ReadonlySet<string>; reveal: boolean }
): ResponseDetail {
  const answersObj = answersFromRow(row);
  const rec = row as unknown as Record<string, unknown>;
  const answers: AnswerItem[] = [];
  for (const step of api.steps) {
    if (step.showIf && !step.showIf(answersObj)) continue;
    for (const q of step.questions) {
      if (SKIP_TYPES.has(q.type) || !(q.id in rec)) continue;
      if (q.showIf && !q.showIf(answersObj)) continue;
      answers.push({
        stepId: step.id,
        stepTitle: step.title,
        questionId: q.id,
        question: q.label,
        answer: formatAnswer(q, rec, api),
      });
    }
  }

  const buyQ = api.steps.flatMap((s) => s.questions).find((q) => q.type === "pricetest");
  const watches = new Map(api.config.buyWatches.map((w) => [w.id, w]));
  const buyTest = (row.buy_test ?? []).map((bt) => ({
    watchId: bt.watch_id,
    watchName: watches.get(bt.watch_id)?.name ?? bt.watch_id,
    newPrice: bt.new_price,
    usedPrice: bt.used_price,
    // 'yes' was an answer until 2026-12-v3; it is no longer an option, so name it here.
    answer: bt.answer ? (bt.answer === "yes" ? "Yes" : buyQ ? labelOf(buyQ, bt.answer) : bt.answer) : NO_ANSWER,
  }));

  return {
    id: row.id,
    receivedAt: row.received_at,
    submittedAt: row.submitted_at,
    startedAt: row.started_at,
    durationSec: row.duration_sec,
    src: row.src,
    design: row.design,
    device: row.device,
    surveyVersion: row.survey_version,
    sellPct: row.sell_pct,
    buyPct: row.buy_pct,
    sellOffer: row.sell_offer,
    isDemo: row.is_demo,
    flags: flagsFor(row, opts.dupIds),
    answers,
    buyTest,
    contactName: opts.reveal ? row.contact_name : maskName(row.contact_name),
    contactEmail: opts.reveal ? row.contact_email : maskEmail(row.contact_email),
    whatsapp: opts.reveal ? row.whatsapp : maskPhone(row.whatsapp),
    whatsappRevealed: opts.reveal,
    consent: row.consent,
    consentAt: row.consent_at,
  };
}
