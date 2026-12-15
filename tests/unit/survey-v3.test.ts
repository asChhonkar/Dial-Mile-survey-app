import { describe, expect, it } from "vitest";
import { paidBand } from "@/lib/analytics/aggregate";
import { loadWatchSurvey, optionLabel, optionValue, questionMap } from "@/lib/survey-def";

// Founder's feedback of 15 Dec 2026, one block per item.
const api = loadWatchSurvey();
const Q = questionMap(api);
const step = (id: string) => api.steps.find((s) => s.id === id)!;
const ids = (stepId: string, answers: Record<string, unknown>) => api.visibleQuestions(step(stepId), answers).map((q) => q.id);
const BUDGETS = Q.get("budget")!.options!.map(optionValue);
const NOT_BUYING = "Not planning to buy";

function session(answers: Record<string, unknown>) {
  const s = api.createSession("C");
  s.answers = answers;
  return s;
}

describe("price paid slider", () => {
  const q = Q.get("paid")!;
  it("runs from Rs 10,000 to Rs 5,00,000+ in steps of Rs 1,000", () => {
    const stops = q.stops!;
    expect(stops[0]).toBe(10_000);
    expect(stops[stops.length - 1]).toBe(500_000);
    expect(stops.slice(1).every((v, i) => v - stops[i] === 1_000)).toBe(true);
    expect(api.sliderLabel(q, 0)).toBe("Rs 10,000");
    expect(api.sliderLabel(q, stops.length - 2)).toBe("Rs 4,99,000");
    expect(api.sliderLabel(q, stops.length - 1)).toBe("Rs 5,00,000+");
    expect(stops[q.defaultIndex!]).toBe(75_000);
  });
  it("is grouped into bands for the dashboard, older answers included", () => {
    expect([10_000, 24_000, 25_000, 99_000, 500_000, 1_000_000].map(paidBand)).toEqual(["10000", "10000", "25000", "75000", "500000", "500000"]);
    expect(paidBand(null)).toBeNull();
  });
});

describe("Selling page", () => {
  const owner = { owned_count: "1", brand: "Casio (G-Shock / Edifice premium)", paid: 0 };
  it("asks 'ever sold' first; the 'imagine' line sits with the offer", () => {
    expect(step("sell").intro).toBe("");
    expect(ids("sell", owner)).toEqual(["sold_before", "sell_answer", "sell_mode"]);
    expect(Q.get("sell_answer")!.lead).toMatch(/^Imagine someone trusted/);
  });
  it("one question covers selling and trading in", () => {
    expect(Q.has("trade_in")).toBe(false);
    expect(Q.get("sell_answer")!.label).toMatch(/sell your watch for this amount today, or trade it in/);
    expect(Q.get("sell_answer")!.options!.map(optionValue)).toEqual(["yes", "trade", "either", "low", "never"]);
    expect(Q.get("sell_answer")!.options!.map(optionLabel)[1]).toMatch(/Trade it in/);
  });
  it("names the watch the offer is about", () => {
    expect(api.offerWatch(session(owner))).toEqual({ brand: "Casio", cost: "Rs 10,000" });
    expect(api.offerWatch(session({ ...owner, brand: "Other", brand_other: " Oris ", paid: 490 }))).toEqual({ brand: "Oris", cost: "Rs 5,00,000+" });
    expect(api.offerWatch(session({ ...owner, brand: "Other" })).brand).toBeNull();
  });
});

describe("Buying page", () => {
  it("has no 'inspected and certified' line", () => {
    expect(step("buy").intro).toBe("");
  });
  it("shows brands and the price test only after a real budget is chosen", () => {
    expect(ids("buy", {})).toEqual(["bought_used_before", "budget"]);
    expect(ids("buy", { budget: NOT_BUYING })).toEqual(["bought_used_before", "budget"]);
    for (const budget of BUDGETS.filter((b) => b !== NOT_BUYING)) {
      expect(ids("buy", { budget })).toEqual(["bought_used_before", "budget", "brands_wanted", "buy_test"]);
    }
  });
  it("every budget gets 2 or 3 watches whose test price is near that budget", () => {
    const RANGE: Record<string, [number, number]> = {
      "Less than Rs 20k": [0, 20_000], "Rs 20k – 50k": [20_000, 50_000], "Rs 50k – 1 lakh": [50_000, 100_000],
      "Rs 1 – 2 lakh": [100_000, 200_000], "Rs 2 – 3 lakh": [200_000, 300_000], "Rs 3 – 5 lakh": [300_000, 500_000],
      "Rs 5 lakh +": [500_000, Infinity],
    };
    for (const [budget, [lo, hi]] of Object.entries(RANGE)) {
      expect(BUDGETS).toContain(budget);
      const rows = api.buyRows({ ...session({ budget }), buyPct: 100 });
      expect(rows.length, budget).toBeGreaterThanOrEqual(2);
      expect(rows.length, budget).toBeLessThanOrEqual(3);
      // within 20% of the band at the middle price level (the market estimate)
      for (const r of rows) expect(r.usedPrice >= lo * 0.8 && r.usedPrice <= hi * 1.2, `${budget}: ${r.name} ${r.usedPrice}`).toBe(true);
    }
    expect(api.buyRows(session({ budget: NOT_BUYING }))).toEqual([]);
  });
  it("every watch has a unique id, a reference and a price source", () => {
    const w = api.config.buyWatches as unknown as { id: string; ref: string; source: string; budgets: string[] }[];
    expect(new Set(w.map((x) => x.id)).size).toBe(w.length);
    for (const x of w) {
      expect(x.ref, x.id).toBeTruthy();
      expect(x.source, x.id).toMatch(/\.com$/);
      for (const b of x.budgets) expect(BUDGETS).toContain(b);
    }
  });
  it("changing the budget drops answers about watches no longer shown", () => {
    const s = session({ budget: "Rs 20k – 50k", buy_test: { "prx-quartz": "definitely", "prx-powermatic": "no" } });
    s.answers.budget = "Rs 50k – 1 lakh";
    api.pruneHidden(s);
    expect(s.answers.buy_test).toEqual({ "prx-powermatic": "no" });
    const q = Q.get("buy_test")!;
    expect(api.validate(q, s.answers.buy_test, s.answers)).toMatch(/each watch/);
    s.answers.budget = NOT_BUYING;
    api.pruneHidden(s);
    expect(s.answers).not.toHaveProperty("buy_test");
    expect(api.buildPayload(s, true).buy_test).toEqual([]);
  });
});
