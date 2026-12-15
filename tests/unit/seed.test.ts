import { beforeAll, describe, expect, it } from "vitest";
import { responseSchema } from "@/lib/schema";
import { loadWatchSurvey, optionValue, questionMap } from "@/lib/survey-def";
import { DAYS, generateSeed, istDay, SEED_SRCS, type SeedDataset } from "@/scripts/seed-lib";

const NOW = new Date();
const W = loadWatchSurvey();
const Q = questionMap(W);
const optionsOf = (id: string) => (Q.get(id)?.options ?? []).map(optionValue);
const stopsOf = (id: string) => Q.get(id)?.stops ?? [];

let data: SeedDataset;

beforeAll(() => {
  data = generateSeed({ now: NOW });
});

describe("seed generator (no DB)", () => {
  it("produces ~300 completed responses and ~120 abandoned sessions", () => {
    expect(data.responses.length).toBeGreaterThanOrEqual(280);
    expect(data.responses.length).toBeLessThanOrEqual(320);
    expect(data.abandonedIds.length).toBeGreaterThanOrEqual(100);
    expect(data.abandonedIds.length).toBeLessThanOrEqual(140);
    const ids = new Set(data.responses.map((r) => r.id));
    expect(ids.size).toBe(data.responses.length);
    for (const a of data.abandonedIds) expect(ids.has(a)).toBe(false);
  });

  it("is reproducible for the same seed and now", () => {
    const again = generateSeed({ now: NOW });
    expect(again.responses.map((r) => r.id)).toEqual(data.responses.map((r) => r.id));
    expect(again.progress.length).toBe(data.progress.length);
  });

  it("every payload passes responseSchema", () => {
    for (const r of data.responses) {
      const res = responseSchema.safeParse(r);
      if (!res.success) throw new Error(`${r.id}: ${JSON.stringify(res.error.issues)}`);
    }
  });

  it("every answer value comes from survey-data.js", () => {
    const singles = [
      "city", "age", "owned_count", "bought_when", "box_papers", "sold_before", "sell_answer",
      "sell_mode", "bought_used_before", "budget", "channel", "interest",
    ];
    const multis = ["brands_wanted", "barriers", "convince"];
    const brands = optionsOf("brand");
    const buyAnswers = optionsOf("buy_test");
    for (const r of data.responses as unknown as Record<string, unknown>[]) {
      for (const f of singles) if (r[f] != null) expect(optionsOf(f), `${f}=${r[f]}`).toContain(r[f]);
      for (const f of multis) {
        const arr = r[f] as string[];
        for (const v of arr) expect(optionsOf(f), `${f}=${v}`).toContain(v);
        const max = Q.get(f)?.max;
        if (max) expect(arr.length).toBeLessThanOrEqual(max);
      }
      const barriers = r.barriers as string[];
      if (barriers.includes("Nothing would stop me")) expect(barriers).toEqual(["Nothing would stop me"]);
      expect(barriers.length).toBeGreaterThan(0);
      expect((r.convince as string[]).length).toBeGreaterThan(0);
      if (r.brand != null) {
        const b = String(r.brand);
        expect(brands.includes(b) || (b.startsWith("Other: ") && b.length > 7), b).toBe(true);
      }
      if (r.paid != null) expect(stopsOf("paid")).toContain(r.paid);
      if (r.sell_min_pct != null) expect(stopsOf("sell_min_pct")).toContain(r.sell_min_pct);
      expect(W.config.sellPctArms).toContain(r.sell_pct);
      expect(W.config.buyPctArms).toContain(r.buy_pct);
      expect(["C", "A", "D"]).toContain(r.design);
      expect(SEED_SRCS.map(([s]) => s)).toContain(r.src);
      expect(r.hp).toBe("");
      expect(r.completed).toBe(true);
      expect(r.last_step).toBe("done");
      const bt = r.buy_test as { watch_id: string; answer: string }[];
      expect(bt.map((x) => x.watch_id)).toEqual(W.config.buyWatches.filter((w) => w.budgets.includes(String(r.budget))).map((w) => w.id));
      expect(bt.length === 0).toBe(r.budget === "Not planning to buy");
      for (const x of bt) expect(buyAnswers).toContain(x.answer);
    }
  });

  it("non-owners have null sell_* fields and no sell progress event; owners have them", () => {
    const sellSteps = new Set(data.progress.filter((p) => p.step === "sell").map((p) => p.response_id));
    let owners = 0;
    for (const r of data.responses as unknown as Record<string, unknown>[]) {
      const owner = r.owned_count !== "None";
      if (!owner) {
        for (const f of ["brand", "paid", "sold_before", "sell_offer", "sell_answer", "sell_min_pct", "trade_in", "sell_mode"]) {
          expect(r[f], `${r.id} ${f}`).toBeNull();
        }
        expect(sellSteps.has(String(r.id))).toBe(false);
      } else {
        owners++;
        expect(r.sell_answer).not.toBeNull();
        expect(r.sell_offer).not.toBeNull();
        expect(sellSteps.has(String(r.id))).toBe(true);
        expect(r.sell_min_pct == null).toBe(r.sell_answer !== "low");
      }
    }
    const share = owners / data.responses.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.65);
  });

  it("completed responses have one progress event per visible step, inside start..submit", () => {
    const byId = new Map<string, typeof data.progress>();
    for (const p of data.progress) byId.set(p.response_id, [...(byId.get(p.response_id) ?? []), p]);
    for (const r of data.responses) {
      const ev = byId.get(r.id) ?? [];
      const expected = r.owned_count === "None"
        ? ["you", "own", "buy", "trust", "contact"]
        : ["you", "own", "sell", "buy", "trust", "contact"];
      expect(ev.map((e) => e.step)).toEqual(expected);
      const start = Date.parse(r.started_at);
      const end = Date.parse(r.submitted_at);
      for (const e of ev) {
        expect(Date.parse(e.at)).toBeGreaterThanOrEqual(start);
        expect(Date.parse(e.received_at)).toBeLessThanOrEqual(end);
        expect(e.design).toBe(r.design);
        expect(e.src).toBe(r.src);
      }
    }
    for (const id of data.abandonedIds) {
      const ev = byId.get(id) ?? [];
      expect(ev.length).toBeGreaterThan(0);
      expect(ev[0].step).toBe("you");
    }
  });

  it("every row is_demo = true, country null, ip_hash 32 hex", () => {
    for (const r of data.responses) {
      expect(r.is_demo).toBe(true);
      expect(r.country).toBeNull();
      expect(r.ip_hash).toMatch(/^[0-9a-f]{32}$/);
    }
    for (const p of data.progress) expect(p.is_demo).toBe(true);
  });

  it("dates fall within the last 21 days (IST) and include today", () => {
    const now = NOW.getTime();
    const oldest = now - DAYS * 24 * 3600 * 1000;
    for (const r of data.responses) {
      const t = Date.parse(r.received_at);
      expect(t).toBeLessThanOrEqual(now);
      expect(t).toBeGreaterThanOrEqual(oldest);
      const lag = t - Date.parse(r.submitted_at);
      expect(lag).toBeGreaterThanOrEqual(0);
      expect(lag).toBeLessThanOrEqual(3000);
    }
    for (const p of data.progress) {
      expect(Date.parse(p.received_at)).toBeLessThanOrEqual(now);
      expect(Date.parse(p.received_at)).toBeGreaterThanOrEqual(oldest - 3600_000);
    }
    const days = new Set(data.responses.map((r) => istDay(Date.parse(r.received_at))));
    expect(days.has(istDay(now))).toBe(true);
    expect(days.size).toBeGreaterThanOrEqual(18);
  });

  it("has realistic skews: mobile-heavy, NCR-heavy, contact details 25–45%, speeders, dup_ip clusters", () => {
    const n = data.responses.length;
    const share = (f: (r: (typeof data.responses)[number]) => boolean) => data.responses.filter(f).length / n;
    expect(share((r) => r.device === "mobile")).toBeGreaterThan(0.65);
    const ncr = ["Delhi", "Noida", "Gurugram", "Ghaziabad / Faridabad"];
    expect(share((r) => ncr.includes(String(r.city)))).toBeGreaterThan(0.65);
    expect(share((r) => r.design === "C")).toBeGreaterThan(0.7);
    const optin = share((r) => !!r.whatsapp);
    expect(share((r) => r.consent)).toBe(1); // compulsory box
    expect(optin).toBeGreaterThan(0.25);
    expect(optin).toBeLessThan(0.45);
    for (const r of data.responses.filter((x) => x.whatsapp)) expect(String(r.whatsapp)).toMatch(/^99999\d{5}$/);
    const dur = (r: (typeof data.responses)[number]) => (Date.parse(r.submitted_at) - Date.parse(r.started_at)) / 1000;
    const speeders = share((r) => dur(r) < 45);
    expect(speeders).toBeGreaterThan(0.02);
    expect(speeders).toBeLessThan(0.1);
    // dup_ip: >3 responses from one ip_hash on one IST day
    const counts = new Map<string, number>();
    for (const r of data.responses) {
      const k = `${r.ip_hash}|${istDay(Date.parse(r.received_at))}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const dupes = [...counts.values()].filter((c) => c > 3);
    expect(dupes.length).toBeGreaterThanOrEqual(2);
    for (const c of dupes) expect(c).toBeLessThanOrEqual(6);
  });

  it("offer acceptance rises with the sell arm", () => {
    const rate = (arm: number) => {
      const rows = data.responses.filter((r) => r.sell_pct === arm && r.sell_answer != null);
      return rows.filter((r) => ["yes", "trade", "either"].includes(String(r.sell_answer))).length / Math.max(1, rows.length);
    };
    const [lo, , hi] = W.config.sellPctArms;
    expect(rate(hi)).toBeGreaterThan(rate(lo));
  });
});
