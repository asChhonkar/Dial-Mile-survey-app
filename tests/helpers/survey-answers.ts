import type { WatchSurveyApi } from "@/lib/survey-def";

const CYCLE = ["yes", "maybe", "no"] as const;

/** Answers for every watch the price test shows at this budget: yes, maybe, no, yes, ... */
export function buyAnswers(api: WatchSurveyApi, budget: string): Record<string, string> {
  const shown = api.config.buyWatches.filter((w) => w.budgets.includes(budget));
  return Object.fromEntries(shown.map((w, i) => [w.id, CYCLE[i % 3]]));
}
