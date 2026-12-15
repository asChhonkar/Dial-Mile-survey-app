/**
 * Builds SurveyMeta (plain, serialisable data) from the real survey-data.js,
 * so the pure aggregation functions never hardcode question text, option
 * order, arms or watches.
 */
import { optionLabel, optionValue, surveyDef, type WatchSurveyApi } from "@/lib/survey-def";
import type { SurveyMeta } from "./types";

export function buildSurveyMeta(api: WatchSurveyApi = surveyDef()): SurveyMeta {
  const optionOrder: Record<string, string[]> = {};
  const optionLabels: Record<string, Record<string, string>> = {};
  const questionLabels: Record<string, string> = {};
  let paidStops: number[] = api.paidStops.slice();
  let sellMinStops: number[] = [];
  let brandsWantedBudgets: string[] | undefined;

  const steps = api.steps.map((s, i) => ({
    id: s.id,
    title: s.title,
    order: i + 1,
    // survey-data.js has no explicit "owners only" flag; the only step with a
    // step-level showIf is "Selling", hidden when owned_count = 'None'.
    ownersOnly: typeof s.showIf === "function",
  }));

  for (const s of api.steps) {
    for (const q of s.questions) {
      questionLabels[q.id] = q.label;
      if (q.options && q.options.length) {
        optionOrder[q.id] = q.options.map(optionValue);
        optionLabels[q.id] = Object.fromEntries(q.options.map((o) => [optionValue(o), optionLabel(o)]));
      }
      if (q.type === "slider" && q.stops) {
        optionOrder[q.id] = q.stops.map(String);
        optionLabels[q.id] = Object.fromEntries(
          q.stops.map((v, i) => [String(v), sliderStopLabel(api, q.format, v, i, q.stops!.length, q.lastStopSuffix)])
        );
        if (q.id === "paid") paidStops = q.stops.slice();
        if (q.id === "sell_min_pct") sellMinStops = q.stops.slice();
      }
    }
  }

  // Which budget answers make brands_wanted visible (from its real showIf).
  const bw = api.steps.flatMap((s) => s.questions).find((q) => q.id === "brands_wanted");
  const budgetOpts = optionOrder["budget"];
  if (bw && budgetOpts) {
    brandsWantedBudgets = bw.showIf ? budgetOpts.filter((b) => !!bw.showIf!({ budget: b })) : budgetOpts.slice();
  }

  return {
    surveyVersion: api.config.surveyVersion,
    steps,
    optionOrder,
    optionLabels,
    questionLabels,
    paidStops,
    sellMinStops,
    sellPctArms: api.config.sellPctArms.slice(),
    buyPctArms: api.config.buyPctArms.slice(),
    buyWatches: api.config.buyWatches.map((w) => ({ id: w.id, name: w.name, newPrice: w.newPrice, refPrice: w.refPrice })),
    brandsWantedBudgets,
  };
}

function sliderStopLabel(
  api: WatchSurveyApi,
  format: string | undefined,
  v: number,
  i: number,
  len: number,
  suffix: string | undefined
): string {
  if (format === "rupees") return api.formatRupees(v) + (i === len - 1 && suffix ? suffix : "");
  if (format === "pctOfPaid") return `${v}% of what they paid`;
  return String(v);
}

let cachedMeta: SurveyMeta | null = null;
/** Cached meta from the app's survey-data.js. */
export function surveyMeta(): SurveyMeta {
  if (!cachedMeta) cachedMeta = buildSurveyMeta();
  return cachedMeta;
}
