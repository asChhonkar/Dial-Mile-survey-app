import type { AiFinding, AiSummaryOutput, CountRow, Distribution } from "@/lib/analytics/types";
import { PRICE_CAVEAT, SMALL_SAMPLE_N } from "./prompt";
import type { AiSnapshot } from "./snapshot";

/**
 * Mock summary (AI_SUMMARY_MOCK=1): a fixed template filled with the REAL
 * aggregate numbers, so the panel, history and storage can be exercised
 * without calling Claude. Its headline always starts with "Mock summary".
 */

export const MOCK_HEADLINE_PREFIX = "Mock summary";

function pct(x: number | null | undefined): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "n/a";
  return `${Math.round(x * 100)}%`;
}

function top(d: Distribution | undefined): CountRow | null {
  if (!d || d.rows.length === 0) return null;
  let best: CountRow | null = null;
  for (const r of d.rows) if (r.n > 0 && (best === null || r.n > best.n)) best = r;
  return best;
}

function confidenceFor(n: number): AiFinding["confidence"] {
  if (n < SMALL_SAMPLE_N) return "low";
  if (n < 100) return "medium";
  return "high";
}

export function buildMockSummary(s: AiSnapshot): AiSummaryOutput {
  const k = s.kpis;
  const caveats: string[] = [
    "This is a mock summary built from a fixed template (AI_SUMMARY_MOCK=1). No AI model read these numbers.",
  ];
  const findings: AiFinding[] = [];

  if (s.demoInSlice > 0) {
    caveats.push(
      `These results include fake demo data (${s.demoInSlice} of ${k.completed} completed responses are demo rows). Remove them with \`npm run unseed\` before drawing conclusions.`
    );
  }

  if (k.completed === 0) {
    caveats.push(PRICE_CAVEAT);
    return {
      headline: `${MOCK_HEADLINE_PREFIX}: no completed responses match these filters yet.`,
      findings: [],
      caveats,
      next_actions: [
        "Share the survey link in at least one channel and check back once responses arrive.",
        "Widen the date range or set the Demo switch to Include to see whether any data exists.",
      ],
      questions_to_investigate: ["Which channel will bring the first 100 completed responses fastest?"],
    };
  }

  // 1. Volume, completion and pace.
  findings.push({
    title: "Response volume and completion",
    explanation: `${k.completed} people completed the survey out of ${k.started} who started it (${pct(k.completionRate)} completion).${
      s.goal.projectedAt30 !== null
        ? ` At the current pace that projects to about ${Math.round(s.goal.projectedAt30)} completes in ${s.goal.windowDays} days, against a target of ${s.goal.target}.`
        : ""
    }`,
    evidence: [
      `Completed: ${k.completed}`,
      `Started: ${k.started}`,
      `Completion rate: ${pct(k.completionRate)}`,
      ...(s.goal.projectedAt30 !== null ? [`Projected at ${s.goal.windowDays} days: ${Math.round(s.goal.projectedAt30)}`] : []),
    ],
    confidence: confidenceFor(k.started),
  });

  // 2. Sell offer arms.
  const arms = s.sellArms.filter((a) => a.n > 0);
  if (arms.length > 0) {
    const best = arms.reduce((b, a) => ((a.rate ?? -1) > (b.rate ?? -1) ? a : b));
    const minN = Math.min(...arms.map((a) => a.n));
    findings.push({
      title: "Willingness to sell at each buy-back offer",
      explanation: `Among ${k.sellOffered} watch owners who saw an offer, ${k.sellAccepted} would sell or trade in at that amount (${pct(k.sellAcceptRate)}). The highest share was at the ${best.arm}% offer (${best.accepted} of ${best.n}).${
        s.sellArmsTooFew ? " Some offer groups are too small to compare yet." : ""
      }`,
      evidence: arms.map((a) => `${a.arm}% offer: ${a.accepted} of ${a.n} would take it (${pct(a.rate)}): ${a.yes} sell, ${a.trade} trade in, ${a.either} either`),
      confidence: s.sellArmsTooFew ? "low" : confidenceFor(minN),
    });
  }
  for (const a of s.sellArms) {
    if (a.n < SMALL_SAMPLE_N) {
      caveats.push(
        `The ${a.arm}% sell offer has only n=${a.n} answers (under ${SMALL_SAMPLE_N}), too few to compare with other offers.`
      );
    }
  }

  // 3. Budget for next watch.
  const budget = top(s.budget);
  if (budget) {
    findings.push({
      title: "Most common budget for the next watch",
      explanation: `The most common budget band is "${budget.label}", chosen by ${budget.n} of ${s.budget.base} people (${pct(budget.pct)}).`,
      evidence: [`Budget "${budget.label}": ${budget.n} of ${s.budget.base} (${pct(budget.pct)})`],
      confidence: confidenceFor(s.budget.base),
    });
    if (s.budget.base < SMALL_SAMPLE_N) {
      caveats.push(`Budget answers come from only n=${s.budget.base} people (under ${SMALL_SAMPLE_N}).`);
    }
  }

  // 4. Top barrier.
  const barrier = top(s.barriers);
  if (barrier) {
    findings.push({
      title: "Biggest barrier to buying pre-owned",
      explanation: `The barrier mentioned most often is "${barrier.label}": ${barrier.n} of ${s.barriers.base} people (${pct(barrier.pct)}).`,
      evidence: [`Barrier "${barrier.label}": ${barrier.n} of ${s.barriers.base} (${pct(barrier.pct)})`],
      confidence: confidenceFor(s.barriers.base),
    });
    if (s.barriers.base < SMALL_SAMPLE_N) {
      caveats.push(`Barrier answers come from only n=${s.barriers.base} people (under ${SMALL_SAMPLE_N}).`);
    }
  }

  // 5. What builds trust.
  const convince = top(s.convince);
  if (convince) {
    findings.push({
      title: "What would build trust",
      explanation: `"${convince.label}" is the most-chosen trust builder: ${convince.n} of ${s.convince.base} people (${pct(convince.pct)}).`,
      evidence: [`Trust builder "${convince.label}": ${convince.n} of ${s.convince.base} (${pct(convince.pct)})`],
      confidence: confidenceFor(s.convince.base),
    });
  }

  if (k.completed < SMALL_SAMPLE_N) {
    caveats.push(`Only ${k.completed} completed responses in total (under ${SMALL_SAMPLE_N}); treat every pattern as a hint, not a result.`);
  }
  caveats.push(PRICE_CAVEAT);

  const headlineParts = [`${k.completed} completed responses (${pct(k.completionRate)} completion)`];
  if (k.sellOffered > 0) headlineParts.push(`${pct(k.sellAcceptRate)} of owners would sell or trade in at the offered price`);
  if (budget) headlineParts.push(`top budget "${budget.label}"`);

  return {
    headline: `${MOCK_HEADLINE_PREFIX}: ${headlineParts.join("; ")}.`,
    findings,
    caveats,
    next_actions: [
      `Keep collecting until every sell offer arm has at least ${SMALL_SAMPLE_N} answers before comparing them.`,
      barrier
        ? `Address the top barrier ("${barrier.label}") directly in the next landing page or WhatsApp message.`
        : "Check the barriers question once more responses arrive.",
      "Compare the test prices with real pre-owned listings before setting any price.",
    ],
    questions_to_investigate: [
      "Does the yes-rate rise steadily with the offer, or is there a threshold price?",
      "Do budgets and barriers differ by traffic source or city?",
    ],
  };
}
