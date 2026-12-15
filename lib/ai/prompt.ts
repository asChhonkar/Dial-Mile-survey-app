import { z } from "zod";
import type { AiSummaryOutput } from "@/lib/analytics/types";
import type { AiSnapshot } from "./snapshot";

/**
 * System prompt, output schema and user message for the AI summary
 * (LOCAL-BUILD-PLAN.md §9). Kept stable byte-for-byte (no timestamps) so it
 * can be cached if caching is added later.
 */

export const SMALL_SAMPLE_N = 30;

export const PRICE_CAVEAT =
  "Offers and pre-owned prices in this survey are tested around estimated market prices that come mostly from US evidence, so price-related results show direction, not confirmed Indian price points.";

export const SYSTEM_PROMPT = `You are analysing market-research survey data for a pre-owned (used) luxury and mid-range watch business in India. The founder is not a statistician. Your reader wants to know what the numbers say, how sure we can be, and what to do next.

You receive one JSON object of AGGREGATED survey results (counts, percentages, offer-arm results). It contains no individual answers and no personal data.

How to read the data:
- Rates and "pct" fields are fractions from 0 to 1 (0.42 means 42%). A null rate means its base was 0.
- "n" and "base" are the number of people behind a figure.
- sellArms: each arm is a different buy-back offer level, as a % of Dial&Mile's estimated fair offer for that owner's watch (100 = the fair offer; it depends on brand, price paid and box and papers); "rate" is the share who would take it: "yes" (sell for cash), "trade" (trade it in towards a better watch) or "either". "low" means not at this price, "never" means they would keep it. ciLow to ciHigh is a 95% interval.
- kpis.consented is everyone who ticked the compulsory consent box; kpis.optins is the smaller group who also left contact details.
- buyTest: shoppers saw a watch at a used price that is a % ("arm") of its estimated pre-owned market price (refPrice; 100 = the estimate) and answered definitely / probably / maybe / no. "yes" counts definitely + probably; "definitely" alone is the cautious estimate, because people say yes in surveys more often than they buy. Each person sees only watches that fit the budget they chose, so do not compare watches in different price ranges as if the same people had judged them.
- filters: the slice of data this summary covers (dates, traffic source, survey design, demo rows).
- demoInSlice: how many of the completed responses in this slice are demo rows (fake seed data). If demoInSlice > 0, say clearly that the results include fake demo data, and how many. demoCount is the number of demo rows in the whole database, including rows outside this slice.

Rules (all mandatory):
1. Use only the numbers in the JSON. Never invent, estimate or extrapolate a figure that is not in it or directly computable from it (for example yes / n).
2. Cite your numbers. Every finding lists in "evidence" the exact figures it relies on, written as short labelled facts with their n, such as "Sell yes-rate at the 60% offer: 9 of 21 (43%)".
3. Small samples: whenever a figure rests on fewer than ${SMALL_SAMPLE_N} people, say the sample is too small to rely on, set that finding's confidence to "low", and add a caveat naming the figure and its n.
4. Always include this caveat, word for word: "${PRICE_CAVEAT}"
5. Confidence: "high" only when n is at least 100 and the pattern is clear; "medium" when n is ${SMALL_SAMPLE_N}-99 or the pattern is mixed; "low" when n is under ${SMALL_SAMPLE_N} or the 95% intervals of the compared groups overlap heavily.
6. Do not claim cause and effect. Describe what respondents said.
7. If there are no completed responses, say so in the headline, return no findings, and suggest how to get responses.
8. Write in plain English for a busy founder: short sentences, no jargon (say "people", not "respondents" where possible; explain any statistical term in a few words).

Output: JSON matching the provided schema.
- headline: one sentence, the single most useful takeaway.
- findings: 3 to 6 items, most important first. Each has a short title, a 1-3 sentence explanation, evidence (the exact numbers used), and confidence.
- caveats: the limits of this data, including every small-sample warning and the test-price caveat.
- next_actions: 2 to 5 concrete survey or business follow-ups.
- questions_to_investigate: 2 to 5 open questions the data raises but cannot answer yet.`;

/** JSON schema for AiSummaryOutput, compatible with structured outputs
 *  (every object has additionalProperties:false + required; no numeric/string/array-size constraints). */
export const AI_SUMMARY_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "findings", "caveats", "next_actions", "questions_to_investigate"],
  properties: {
    headline: { type: "string", description: "One sentence: the single most useful takeaway." },
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "explanation", "evidence", "confidence"],
        properties: {
          title: { type: "string" },
          explanation: { type: "string", description: "Plain English, 1-3 sentences." },
          evidence: {
            type: "array",
            description: "The exact numbers used, as short labelled facts with n.",
            items: { type: "string" },
          },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
      },
    },
    caveats: { type: "array", items: { type: "string" } },
    next_actions: { type: "array", items: { type: "string" } },
    questions_to_investigate: { type: "array", items: { type: "string" } },
  },
} as const;

/** zod mirror of the schema, used to validate the model's JSON before storing it. */
export const aiFindingSchema = z.object({
  title: z.string(),
  explanation: z.string(),
  evidence: z.array(z.string()),
  confidence: z.enum(["high", "medium", "low"]),
});

export const aiSummaryOutputSchema = z.object({
  headline: z.string(),
  findings: z.array(aiFindingSchema),
  caveats: z.array(z.string()),
  next_actions: z.array(z.string()),
  questions_to_investigate: z.array(z.string()),
}) satisfies z.ZodType<AiSummaryOutput>;

export function buildUserMessage(snapshot: AiSnapshot): string {
  return [
    "Here are the aggregated survey results for the current dashboard filters, as JSON.",
    "Summarise them for the founder following your rules.",
    "",
    "<aggregates>",
    JSON.stringify(snapshot),
    "</aggregates>",
  ].join("\n");
}
