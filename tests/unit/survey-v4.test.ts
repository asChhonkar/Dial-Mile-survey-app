import { describe, expect, it } from "vitest";
import { loadWatchSurvey, optionValue, questionMap } from "@/lib/survey-def";

// Survey v4 (founder, 16 Dec 2026): prices from each watch's estimated market price,
// levels kept per browser, realistic seller offers, "how sure" answers.
const api = loadWatchSurvey();
const Q = questionMap(api);

function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe("price levels are kept per browser", () => {
  it("a reload or a switch of design shows the same levels", () => {
    const storage = memoryStorage();
    const first = loadWatchSurvey({ storage }).createSession("C");
    expect(first.armsReused).toBe(false);
    for (let i = 0; i < 20; i++) {
      const again = loadWatchSurvey({ storage }).createSession(i % 2 ? "B" : "C");
      expect([again.buyPct, again.sellPct, again.armsReused]).toEqual([first.buyPct, first.sellPct, true]);
    }
  });
  it("?arms=new draws again; a stored level from another version or not in the arms is ignored", () => {
    const storage = memoryStorage();
    loadWatchSurvey({ storage }).createSession("C");
    expect(loadWatchSurvey({ storage, search: "?arms=new" }).createSession("C").armsReused).toBe(false);
    storage.setItem("dm-arms", JSON.stringify({ v: "2026-12-v3", buy: 100, sell: 100 }));
    expect(loadWatchSurvey({ storage }).createSession("C").armsReused).toBe(false);
    storage.setItem("dm-arms", JSON.stringify({ v: api.config.surveyVersion, buy: 65, sell: 100 }));
    expect(loadWatchSurvey({ storage }).createSession("C").armsReused).toBe(false);
  });
  it("different browsers still get all three levels", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 200; i++) seen.add(loadWatchSurvey({ storage: memoryStorage() }).createSession("C").buyPct);
    expect([...seen].sort((a, b) => a - b)).toEqual([85, 100, 115]);
  });
});

describe("buying prices come from each watch's market estimate", () => {
  const W = api.config.buyWatches;
  it("each watch has a market estimate below new, with its basis", () => {
    for (const w of W) {
      expect(w.refPrice, w.id).toBeLessThan(w.newPrice);
      expect(w.basis, w.id).toBeTruthy();
    }
    expect(W.map((w) => w.id)).not.toContain("tank-must");
  });
  it("the share of new differs by watch, and no price reaches new", () => {
    const shares = new Set(W.map((w) => Math.round((api.usedPrice(w, 100) / w.newPrice) * 100)));
    expect(shares.size).toBeGreaterThan(8);
    for (const w of W) for (const arm of api.config.buyPctArms) expect(api.usedPrice(w, arm)).toBeLessThan(w.newPrice);
  });
  it("answers are definitely / probably / maybe / no; the card states the condition", () => {
    const q = Q.get("buy_test")!;
    expect(q.options!.map(optionValue)).toEqual(["definitely", "probably", "maybe", "no"]);
    expect(q.lead).toBe(api.config.buyStandard);
    expect(api.config.buyStandard).toMatch(/6-month/); // same warranty as the trust question
    expect(Q.get("convince")!.options).toContain("6-month warranty");
  });
});

describe("seller offer follows the brand and box and papers", () => {
  const paid = api.paidStops.indexOf(300_000);
  const offer = (brand: string, box_papers = "Both", sellPct = 100) =>
    api.sellOffer({ ...api.createSession("C"), sellPct, answers: { brand, paid, box_papers } });
  it("a Tudor owner gets more than a Seiko owner who paid the same", () => {
    expect(offer("Tudor")).toBeGreaterThan(offer("Seiko")!);
    expect(offer("Tudor")).toBe(178_000); // 3,00,000 x 0.74 x 1 x 0.8
  });
  it("missing box and papers lowers the offer; levels scale it", () => {
    expect(offer("Omega", "Neither")).toBeLessThan(offer("Omega")!);
    expect(offer("Omega", "Both", 115)).toBeGreaterThan(offer("Omega", "Both", 85)!);
  });
  it("changing the brand after answering clears the old answer", () => {
    const s = { ...api.createSession("C"), answers: { owned_count: "1", brand: "Seiko", paid, box_papers: "Both", sell_answer: "yes" } as Record<string, unknown> };
    api.pruneHidden(s);
    s.answers.brand = "Omega";
    api.pruneHidden(s);
    expect(s.answers).not.toHaveProperty("sell_answer");
  });
  it("wording: 'If you sold your watch, which would you prefer?'", () => {
    expect(Q.get("sell_mode")!.label).toBe("If you sold your watch, which would you prefer?");
  });
});
