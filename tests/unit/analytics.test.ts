import { beforeAll, describe, expect, it } from "vitest";
import {
  addDays,
  brandBucket,
  buildSummary,
  buyTest,
  distribution,
  dupIpIds,
  flagsFor,
  funnel,
  goalTracker,
  istDay,
  istDayStartIso,
  multiDistribution,
  paginate,
  perDay,
  searchRows,
  sellArms,
  sortRows,
  startedSessions,
  toListRow,
  usedPriceFor,
} from "@/lib/analytics/aggregate";
import { buildDetail, NO_ANSWER, type DetailRow } from "@/lib/analytics/detail";
import { buildSurveyMeta } from "@/lib/analytics/meta";
import { median, ratio, wilson } from "@/lib/analytics/stats";
import type { DashboardSummary, SurveyMeta } from "@/lib/analytics/types";
import { loadWatchSurvey, type WatchSurveyApi } from "@/lib/survey-def";
import { fid, fixture, owner, progressFixture, row } from "../fixtures/analytics-fixture";

let api: WatchSurveyApi;
let meta: SurveyMeta;
beforeAll(() => {
  api = loadWatchSurvey();
  meta = buildSurveyMeta(api);
});

const NOW = new Date("2026-12-13T10:00:00.000Z"); // 15:30 IST, 13 Dec

describe("stats", () => {
  it("wilson 95% matches known values", () => {
    const a = wilson(0, 10);
    expect(a.low).toBe(0);
    expect(a.high).toBeCloseTo(0.27753, 5);
    const b = wilson(5, 10);
    expect(b.low).toBeCloseTo(0.23659, 5);
    expect(b.high).toBeCloseTo(0.76341, 5);
    const c = wilson(10, 10);
    expect(c.low).toBeCloseTo(0.72247, 5);
    expect(c.high).toBe(1);
    const d = wilson(3, 4);
    expect(d.low).toBeCloseTo(0.30064, 5);
    expect(d.high).toBeCloseTo(0.95441, 5);
  });
  it("wilson with n = 0 is null", () => {
    expect(wilson(0, 0)).toEqual({ low: null, high: null });
  });
  it("median", () => {
    expect(median([])).toBeNull();
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([null, 5, undefined, NaN])).toBe(5);
  });
  it("ratio is null on a zero base", () => {
    expect(ratio(1, 0)).toBeNull();
    expect(ratio(1, 4)).toBe(0.25);
  });
});

describe("days (IST)", () => {
  it("istDay flips at 18:30 UTC", () => {
    expect(istDay("2026-12-12T18:29:59Z")).toBe("2026-12-12");
    expect(istDay("2026-12-12T18:30:00Z")).toBe("2026-12-13");
  });
  it("addDays crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("istDayStartIso", () => {
    expect(Date.parse(istDayStartIso("2026-12-13"))).toBe(Date.parse("2026-12-12T18:30:00Z"));
  });
});

describe("meta from survey-data.js", () => {
  it("steps in survey order; only Selling is owners-only", () => {
    expect(meta.steps.map((s) => s.id)).toEqual(["you", "own", "sell", "buy", "trust", "contact"]);
    expect(meta.steps.filter((s) => s.ownersOnly).map((s) => s.id)).toEqual(["sell"]);
    expect(meta.steps[0].order).toBe(1);
  });
  it("arms, stops, watches, labels", () => {
    expect(meta.sellPctArms).toEqual([85, 100, 115]);
    expect(meta.buyPctArms).toEqual([85, 100, 115]);
    expect(meta.sellMinStops).toEqual([30, 40, 50, 60, 70, 80, 90, 100]);
    expect(meta.paidStops[0]).toBe(10000);
    expect(meta.buyWatches.length).toBeGreaterThan(6);
    expect(meta.optionLabels.sell_answer.low).toBe("Not at this price");
    expect(meta.questionLabels.city).toBe("Where do you live?");
    expect(meta.optionLabels.paid["500000"]).toBe("Rs 5,00,000+");
    expect(meta.optionLabels.sell_min_pct["70"]).toBe("70% of what they paid");
  });
  it("brandsWantedBudgets comes from the real showIf", () => {
    expect(meta.brandsWantedBudgets).toBeDefined();
    expect(meta.brandsWantedBudgets).not.toContain("Not planning to buy");
    expect(meta.brandsWantedBudgets).toHaveLength(meta.optionOrder.budget.length - 1);
  });
});

describe("distributions", () => {
  it("survey order with zero rows, unknown values after, pct over answered", () => {
    const d = distribution(["b", "x", "a", "b", null], { order: ["a", "b", "c"], labels: { a: "A!" } });
    expect(d.base).toBe(4);
    expect(d.rows.map((r) => [r.key, r.n])).toEqual([["a", 1], ["b", 2], ["c", 0], ["x", 1]]);
    expect(d.rows[0].label).toBe("A!");
    expect(d.rows[1].pct).toBe(0.5);
  });
  it("no order → n desc, then key", () => {
    const d = distribution(["wa", "ig", "ig", "li", "wa", "ig"]);
    expect(d.rows.map((r) => r.key)).toEqual(["ig", "wa", "li"]);
  });
  it("empty → pct null", () => {
    const d = distribution([], { order: ["a"] });
    expect(d.base).toBe(0);
    expect(d.rows[0]).toEqual({ key: "a", label: "a", n: 0, pct: null });
  });
  it("multi-select counts each respondent once per option, over the given base", () => {
    const d = multiDistribution([["a", "b"], ["a", "a"], []], 4, { order: ["a", "b"] });
    expect(d.rows.map((r) => [r.key, r.n, r.pct])).toEqual([["a", 2, 0.5], ["b", 1, 0.25]]);
  });
  it("brandBucket folds free-text Other", () => {
    expect(brandBucket("Other: Fossil")).toBe("Other");
    expect(brandBucket("Seiko")).toBe("Seiko");
    expect(brandBucket(null)).toBeNull();
  });
});

describe("quality flags", () => {
  it("dup_ip needs MORE than 3 on the same IST day", () => {
    const four = [1, 2, 3, 4].map((i) => ({ id: `a${i}`, ip_hash: "X", day: "2026-12-10" }));
    expect(dupIpIds(four).size).toBe(4);
    expect(dupIpIds(four.slice(0, 3)).size).toBe(0);
    const split = four.map((r, i) => ({ ...r, day: i < 2 ? "2026-12-10" : "2026-12-11" }));
    expect(dupIpIds(split).size).toBe(0);
    expect(dupIpIds(four.map((r) => ({ ...r, ip_hash: null }))).size).toBe(0);
  });
  it("speeder is duration < 45", () => {
    const none = new Set<string>();
    expect(flagsFor({ id: "x", duration_sec: 44 }, none)).toEqual(["speeder"]);
    expect(flagsFor({ id: "x", duration_sec: 45 }, none)).toEqual([]);
    expect(flagsFor({ id: "x", duration_sec: null }, new Set(["x"]))).toEqual(["dup_ip"]);
  });
});

describe("sell arms, buy test, funnel, started, perDay, goal", () => {
  it("sellArms counts by arm with Wilson CI", () => {
    const arms = sellArms(fixture(), meta.sellPctArms);
    const extra = sellArms([owner({ sell_answer: "trade" }), owner({ sell_answer: "either" }), owner({ sell_answer: "low" })], [100])[0];
    expect(extra).toMatchObject({ n: 3, yes: 0, trade: 1, either: 1, low: 1, accepted: 2, rate: 2 / 3 });
    expect(arms.map((a) => [a.arm, a.n, a.yes, a.low, a.never])).toEqual([
      [85, 1, 1, 0, 0],
      [100, 2, 1, 1, 0],
      [115, 1, 0, 0, 1],
    ]);
    expect(arms[1].rate).toBe(0.5);
    expect(arms[1].ciLow).toBeCloseTo(0.09453, 5);
    expect(arms[1].ciHigh).toBeCloseTo(0.90547, 5);
    expect(arms[2].rate).toBe(0);
  });
  it("sellArms keeps empty arms with null rate", () => {
    const arms = sellArms([], [35, 45]);
    expect(arms).toHaveLength(2);
    expect(arms[0]).toMatchObject({ n: 0, rate: null, ciLow: null, ciHigh: null });
  });
  it("buyTest by watch × arm", () => {
    const cells = buyTest(fixture(), meta);
    // every current watch x arm, plus "seamaster" (an earlier version's watch) at the two arms seen
    expect(cells).toHaveLength(meta.buyWatches.length * 3 + 2);
    expect(cells[cells.length - 1]).toMatchObject({ watchId: "seamaster", unlisted: true });
    const get = (w: string, a: number) => cells.find((c) => c.watchId === w && c.arm === a)!;
    expect(get("prx-powermatic", 100)).toMatchObject({ n: 2, yes: 2, maybe: 0, no: 0, newPrice: 83500 });
    expect(get("seastar-1000", 100)).toMatchObject({ n: 2, yes: 1, maybe: 1, no: 0, usedPrice: 55000, refPrice: 55000 });
    expect(get("prospex-diver", 100)).toMatchObject({ n: 2, no: 2 });
    expect(get("seamaster", 100)).toMatchObject({ n: 1, no: 1 });
    expect(get("prx-powermatic", 115)).toMatchObject({ n: 1, no: 1 });
    expect(get("prx-quartz", 85)).toMatchObject({ n: 0 });
    expect(usedPriceFor({ newPrice: 95000, refPrice: 55000 }, 115)).toBe(63500);
    // the dashboard prices every watch exactly as the survey does
    for (const w of api.config.buyWatches) for (const arm of meta.buyPctArms) expect(usedPriceFor(w, arm), `${w.id} ${arm}`).toBe(api.usedPrice(w, arm));
    // answers at price levels from earlier versions are kept apart, at the price those people saw
    const old = buyTest([row({ buy_pct: 65, buy_test: [{ watch_id: "seiko-5", new_price: 35000, used_price: 22500, answer: "definitely" }] })], meta);
    expect(old.find((c) => c.arm === 65)).toMatchObject({ unlisted: true, usedPrice: 22500, n: 1, yes: 1, definitely: 1 });
  });
  it("funnel: distinct sessions per step + submitted", () => {
    const rows = fixture();
    const f = funnel(progressFixture(rows), rows.length, meta);
    expect(f.map((s) => [s.step, s.sessions])).toEqual([
      ["you", 8],
      ["own", 7],
      ["sell", 4],
      ["buy", 6],
      ["trust", 6],
      ["contact", 6],
      ["submitted", 6],
    ]);
    expect(f[1].pctOfStart).toBe(7 / 8);
    expect(f[0].pctOfStart).toBe(1);
    expect(f.find((s) => s.step === "sell")!.ownersOnly).toBe(true);
    expect(f[6].order).toBe(7);
    expect(f[0].label).toBe("About you");
  });
  it("funnel with no progress has null pctOfStart", () => {
    expect(funnel([], 3, meta)[6]).toMatchObject({ sessions: 3, pctOfStart: null });
  });
  it("startedSessions unites progress sessions and completed ids", () => {
    const rows = fixture();
    expect(startedSessions(rows, progressFixture(rows)).size).toBe(8);
    const noProgress = startedSessions(rows, []);
    expect(noProgress.size).toBe(6);
    expect(noProgress.get(rows[4].id)).toBe("2026-12-12");
  });
  it("perDay fills gaps up to today IST", () => {
    const rows = fixture();
    const started = startedSessions(rows, progressFixture(rows));
    expect(perDay(rows, started, {}, "2026-12-13")).toEqual([
      { day: "2026-12-10", completed: 4, started: 4 },
      { day: "2026-12-11", completed: 0, started: 2 },
      { day: "2026-12-12", completed: 2, started: 2 },
      { day: "2026-12-13", completed: 0, started: 0 },
    ]);
    const bounded = perDay(rows, started, { from: "2026-12-09", to: "2026-12-10" }, "2026-12-13");
    expect(bounded.map((d) => d.day)).toEqual(["2026-12-09", "2026-12-10"]);
    expect(perDay([], new Map(), {}, "2026-12-13")).toEqual([]);
  });
  it("goalTracker pace", () => {
    const g = goalTracker(fixture(), "2026-12-13");
    expect(g).toEqual({
      target: 1000,
      paceLow: 800,
      paceHigh: 1000,
      windowDays: 30,
      completed: 6,
      firstDay: "2026-12-10",
      daysElapsed: 4,
      expectedByTodayLow: 107,
      expectedByTodayHigh: 133,
      projectedAt30: 45,
    });
    expect(goalTracker([], "2026-12-13")).toMatchObject({ firstDay: null, daysElapsed: 0, projectedAt30: null, expectedByTodayLow: 0 });
  });
});

describe("buildSummary on the fixture", () => {
  let s: DashboardSummary;
  beforeAll(() => {
    const rows = fixture();
    s = buildSummary(rows, progressFixture(rows), meta, {
      filters: { demo: "include" },
      demoCount: 7,
      options: { srcs: ["ig"], designs: ["C"] },
      now: NOW,
    });
  });
  it("KPIs", () => {
    expect(s.kpis).toEqual({
      completed: 6,
      started: 8,
      completionRate: 0.75,
      medianDurationSec: 200,
      owners: 4,
      ownersPct: 4 / 6,
      sellOffered: 4,
      sellAccepted: 2,
      sellAcceptRate: 0.5,
      consented: 2,
      optins: 2,
    });
    expect(s.demoCount).toBe(7);
    expect(s.lastResponseAt).toBe("2026-12-12T06:00:00.000Z");
    expect(s.generatedAt).toBe(NOW.toISOString());
    expect(s.today).toBe("2026-12-13");
    expect(s.signalCheck.completed).toBe(6);
    expect(s.signalCheck.share).toBe(s.signalCheck.withoutProgress / 6);
  });
  it("quality flags (dup_ip computed over rows when no dupIds given)", () => {
    expect(s.quality).toEqual({ speeders: 1, dupIp: 4, flagged: 4 });
  });
  it("sell", () => {
    expect(s.sellArmsTooFew).toBe(true);
    expect(s.sellMinPct.base).toBe(1);
    expect(s.sellMinPct.rows.map((r) => r.key)).toEqual(["30", "40", "50", "60", "70", "80", "90", "100"]);
    expect(s.sellMinPct.rows.find((r) => r.key === "70")).toMatchObject({ n: 1, pct: 1 });
  });
  it("market distributions", () => {
    const n = (d: { rows: { key: string; n: number }[] }, k: string) => d.rows.find((r) => r.key === k)?.n;
    expect(s.brandsOwned.base).toBe(4);
    expect(n(s.brandsOwned, "Seiko")).toBe(3);
    expect(n(s.brandsOwned, "Other")).toBe(1);
    expect(s.brandsOwned.rows[s.brandsOwned.rows.length - 1].key).toBe("Other");
    expect(s.brandsWanted.base).toBe(5); // r4 ("Not planning to buy") never saw it
    expect(s.brandsWanted.rows.find((r) => r.key === "Omega")).toMatchObject({ n: 2, pct: 0.4 });
    expect(s.paid.base).toBe(4);
    expect(s.paid.rows.find((r) => r.key === "500000")).toMatchObject({ n: 1, label: "Rs 5,00,000 or more" });
    expect(n(s.paid, "50000")).toBe(3);
    expect(s.barriers.base).toBe(6);
    expect(s.barriers.rows[0]).toMatchObject({ key: "Fear of fakes", n: 6, pct: 1 });
    expect(n(s.barriers, "No warranty")).toBe(1);
    expect(n(s.convince, "7-day return")).toBe(1);
    expect(s.city.rows.slice(0, 3).map((r) => [r.key, r.n])).toEqual([["Delhi", 3], ["Noida", 2], ["Gurugram", 1]]);
    expect(s.srcChannel.rows.map((r) => [r.key, r.n])).toEqual([["ig", 3], ["wa", 2], ["li", 1]]);
    expect(s.device.rows.map((r) => [r.key, r.n])).toEqual([["mobile", 5], ["desktop", 1]]);
    expect(n(s.channelPref, "WhatsApp")).toBe(1);
    expect(s.interest.base).toBe(1);
    expect(s.sellMode.base).toBe(4);
    expect(n(s.sellAnswer, "yes")).toBe(2);
    expect(s.sellAnswer.rows.map((r) => r.key)).toEqual(["yes", "trade", "either", "low", "never"]);
    expect(n(s.boughtUsedBefore, "No")).toBe(6);
    expect(n(s.budget, "Not planning to buy")).toBe(1);
    expect(s.budget.rows.slice(0, 2).map((r) => r.label)).toEqual(["Less than Rs 20k", "Rs 20k – 50k"]);
  });
  it("funnel / perDay / goal / options / placeholders", () => {
    expect(s.funnel[0].sessions).toBe(8);
    expect(s.perDay).toHaveLength(4);
    expect(s.goal.completed).toBe(6);
    expect(s.options).toEqual({ srcs: ["ig"], designs: ["C"] });
    expect(s.priceNote).toMatch(/estimated market prices/);
    expect(s.sellArmsEarlier).toBe(0);
  });
  it("explicit whole-set dupIds override", () => {
    const rows = fixture();
    const t = buildSummary(rows, [], meta, { filters: { demo: "include" }, demoCount: 0, options: { srcs: [], designs: [] }, dupIds: new Set([rows[5].id]), now: NOW });
    expect(t.quality).toEqual({ speeders: 1, dupIp: 1, flagged: 2 });
    expect(t.kpis.started).toBe(6); // no progress → completed ids still count
  });
  it("empty input does not throw and gives nulls", () => {
    const e = buildSummary([], [], meta, { filters: { demo: "exclude" }, demoCount: 0, options: { srcs: [], designs: [] }, now: NOW });
    expect(e.kpis).toMatchObject({ completed: 0, started: 0, completionRate: null, medianDurationSec: null, ownersPct: null, sellAcceptRate: null });
    expect(e.lastResponseAt).toBeNull();
    expect(e.perDay).toEqual([]);
  });
});

describe("responses list helpers", () => {
  it("searchRows: case-insensitive over city / brand / src / brands_wanted", () => {
    const rows = fixture();
    expect(searchRows(rows, "noida").length).toBe(2);
    expect(searchRows(rows, "FOSSIL").map((r) => r.id)).toEqual([rows[1].id]);
    expect(searchRows(rows, "li").map((r) => r.id)).toContain(rows[5].id); // src li
    expect(searchRows(rows, "rolex").map((r) => r.id)).toEqual([rows[5].id]); // brands_wanted
    expect(searchRows(rows, "  ").length).toBe(6);
    expect(searchRows(rows, "zzz")).toEqual([]);
  });
  it("sortRows", () => {
    const rows = fixture();
    const ids = (sorted: typeof rows) => sorted.map((r) => rows.indexOf(r) + 1);
    expect(ids(sortRows(rows, "received_desc", meta))).toEqual([6, 5, 4, 3, 2, 1]);
    expect(ids(sortRows(rows, "received_asc", meta))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ids(sortRows(rows, "duration_asc", meta))).toEqual([1, 6, 3, 2, 4, 5]); // null last; 200s tie → newest first
    expect(ids(sortRows(rows, "duration_desc", meta))).toEqual([4, 3, 2, 6, 1, 5]);
    expect(ids(sortRows(rows, "city", meta)).slice(0, 4)).toEqual([5, 3, 1, 4]); // Delhi (newest first), Gurugram
    expect(ids(sortRows(rows, "src", meta))).toEqual([4, 3, 1, 6, 5, 2]);
    expect(ids(sortRows(rows, "budget", meta))[5]).toBe(4); // "Not planning to buy" is the last option
  });
  it("toListRow masks WhatsApp and never carries ip_hash", () => {
    const rows = fixture();
    const l = toListRow(rows[0], dupIpIds(rows));
    expect(l.whatsappMasked).toBe("98xxxxxx12");
    expect(l.flags).toEqual(["speeder", "dup_ip"]);
    expect(l.owner).toBe(true);
    expect(JSON.stringify(l)).not.toContain("9876543212");
    expect(Object.keys(l)).not.toContain("ip_hash");
    expect(Object.keys(l)).not.toContain("whatsapp");
    expect(toListRow(rows[4], new Set()).whatsappMasked).toBe("99xxxxxx55");
    expect(toListRow(rows[3], new Set()).owner).toBe(false);
  });
  it("paginate", () => {
    expect(paginate([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4]);
    expect(paginate([1, 2, 3], 3, 2)).toEqual([]);
  });
});

describe("detail mapping", () => {
  const detailRow = (over: Partial<DetailRow> = {}): DetailRow => ({
    ...owner({
      id: fid(500),
      sell_answer: "low",
      sell_min_pct: 70,
      paid: 50000,
      brands_wanted: ["Tissot", "Omega"],
      barriers: ["Fear of fakes", "No warranty"],
      whatsapp: "9876543212",
      consent: true,
      consent_at: "2026-12-10T06:00:00.000Z",
      buy_test: [
        { watch_id: "seiko-5", new_price: 35000, used_price: 23000, answer: "yes" },
        { watch_id: "prx-quartz", new_price: 44000, used_price: 28500, answer: null },
      ],
    }),
    started_at: "2026-12-10T05:55:00.000Z",
    submitted_at: "2026-12-10T05:59:00.000Z",
    ...over,
  });

  it("maps labels and option text; multi joined; unanswered '—'", () => {
    const d = buildDetail(detailRow(), api, { dupIds: new Set(), reveal: false });
    const a = (q: string) => d.answers.find((x) => x.questionId === q);
    expect(a("city")).toMatchObject({ question: "Where do you live?", answer: "Delhi", stepId: "you", stepTitle: "About you" });
    expect(a("sell_answer")!.answer).toBe("Not at this price");
    expect(a("sell_min_pct")!.answer).toBe("70% of what you paid (Rs 35,000)");
    expect(a("paid")!.answer).toBe("Rs 50,000");
    expect(a("brands_wanted")!.answer).toBe("Tissot, Omega");
    expect(a("barriers")!.answer).toBe("Fear of fakes, No warranty");
    expect(a("interest")!.answer).toBe(NO_ANSWER);
    expect(d.answers.map((x) => x.questionId)).not.toContain("whatsapp");
    expect(d.answers.map((x) => x.questionId)).not.toContain("buy_test");
    expect(d.buyTest[0]).toEqual({ watchId: "seiko-5", watchName: "Seiko 5 Sports automatic", newPrice: 35000, usedPrice: 23000, answer: "Yes" });
    expect(d.buyTest[1].answer).toBe(NO_ANSWER);
    // answers follow survey order
    expect(d.answers[0].questionId).toBe("city");
  });
  it("masked by default, real number with reveal", () => {
    const masked = buildDetail(detailRow(), api, { dupIds: new Set(), reveal: false });
    expect(masked.whatsapp).toBe("98xxxxxx12");
    expect(masked.whatsappRevealed).toBe(false);
    const shown = buildDetail(detailRow(), api, { dupIds: new Set(), reveal: true });
    expect(shown.whatsapp).toBe("9876543212");
    expect(shown.whatsappRevealed).toBe(true);
  });
  it("non-owners skip hidden owner questions and the Selling step", () => {
    const d = buildDetail({ ...row({ id: fid(501) }), started_at: null, submitted_at: null }, api, { dupIds: new Set([fid(501)]), reveal: false });
    const ids = d.answers.map((x) => x.questionId);
    expect(ids).toContain("owned_count");
    expect(ids).not.toContain("brand");
    expect(ids).not.toContain("sell_answer");
    expect(d.answers.find((x) => x.questionId === "owned_count")!.answer).toBe("None");
    expect(d.flags).toEqual(["dup_ip"]);
    expect(d.whatsapp).toBeNull();
  });
  it("free-text Other brand shows the stored text", () => {
    const d = buildDetail(detailRow({ brand: "Other: Fossil" }), api, { dupIds: new Set(), reveal: false });
    expect(d.answers.find((x) => x.questionId === "brand")!.answer).toBe("Other: Fossil");
  });
});
