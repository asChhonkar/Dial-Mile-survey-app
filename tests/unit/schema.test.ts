import { describe, expect, it } from "vitest";
import { z } from "zod";
import { progressSchema, responseSchema } from "@/lib/schema";
import { loadWatchSurvey, optionValue, type WatchSurveyApi } from "@/lib/survey-def";
import { buyAnswers } from "../helpers/survey-answers";

// The zod schema must accept the REAL payload that public/shared/survey-data.js
// builds in the browser (LOCAL-BUILD-PLAN.md §7.5 unit test 1).

const SELL_MIN_STOPS = [30, 40, 50, 60, 70, 80, 90, 100]; // asserted against the slider below

function question(api: WatchSurveyApi, id: string) {
  for (const s of api.steps) for (const q of s.questions) if (q.id === id) return q;
  throw new Error(`question ${id} not found`);
}

/** Real option value at index i of question id (fails if the option does not exist). */
function opt(api: WatchSurveyApi, id: string, i: number): string {
  const o = question(api, id).options?.[i];
  if (o === undefined) throw new Error(`question ${id} has no option ${i}`);
  return optionValue(o);
}

function ownerAnswers(api: WatchSurveyApi, sellAnswer: "yes" | "trade" | "either" | "low" | "never") {
  const a: Record<string, unknown> = {
    city: opt(api, "city", 1),
    age: opt(api, "age", 1),
    owned_count: opt(api, "owned_count", 1),
    brand: opt(api, "brand", 0),
    paid: 3, // stop index
    bought_when: opt(api, "bought_when", 1),
    box_papers: opt(api, "box_papers", 0),
    sold_before: opt(api, "sold_before", 1),
    sell_answer: sellAnswer,
    sell_mode: opt(api, "sell_mode", 0),
    bought_used_before: opt(api, "bought_used_before", 1),
    budget: opt(api, "budget", 1),
    brands_wanted: [opt(api, "brands_wanted", 0), opt(api, "brands_wanted", 1)],
    buy_test: buyAnswers(api, opt(api, "budget", 1)),
    barriers: [opt(api, "barriers", 0), opt(api, "barriers", 1)],
    convince: [opt(api, "convince", 0), opt(api, "convince", 2), opt(api, "convince", 4)],
    channel: opt(api, "channel", 1),
    interest: opt(api, "interest", 0),
    whatsapp: { number: "", consent: true },
  };
  if (sellAnswer === "low") a.sell_min_pct = 3; // stop index → 60%
  return a;
}

function payloadFor(answers: Record<string, unknown>, extra?: (api: WatchSurveyApi) => void) {
  const api = loadWatchSurvey({ search: "?src=test" });
  const session = api.createSession("C");
  session.answers = answers;
  extra?.(api);
  api.pruneHidden(session);
  session.lastStep = "done";
  return { api, session, payload: api.buildPayload(session, true) };
}

describe("survey definition sanity", () => {
  it("sell_min_pct stops match the values this test expects", () => {
    const api = loadWatchSurvey();
    expect(question(api, "sell_min_pct").stops).toEqual(SELL_MIN_STOPS);
  });
});

describe("responseSchema accepts real buildPayload output", () => {
  it("owner who answers 'low' (sell_min_pct set)", () => {
    const api0 = loadWatchSurvey();
    const { api, session, payload } = payloadFor(ownerAnswers(api0, "low"));
    const r = responseSchema.safeParse(payload);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (!r.success) return;
    expect(r.data.id).toBe(session.id);
    expect(r.data.design).toBe("C");
    expect(r.data.src).toBe("test");
    expect(r.data.completed).toBe(true);
    expect(r.data.paid).toBe(api.paidStops[3]);
    expect(r.data.sell_answer).toBe("low");
    expect(r.data.sell_min_pct).toBe(60);
    expect(r.data.sell_offer).toBe(api.sellOffer(session));
    expect(r.data.sell_offer).toBeGreaterThan(0);
    expect(Object.fromEntries(r.data.buy_test.map((b) => [b.watch_id, b.answer]))).toEqual(buyAnswers(api, opt(api, "budget", 1)));
    expect(r.data.buy_test.length).toBeGreaterThan(0);
    expect(r.data.brands_wanted).toHaveLength(2);
    expect(r.data.convince).toHaveLength(3);
    expect(r.data.whatsapp).toBeNull();
    expect(r.data.consent).toBe(true);
    expect(r.data.consent_at).not.toBeNull();
    expect(r.data.hp).toBe("");
  });

  it("owner who would trade in, or either: stored in sell_answer, trade_in stays null", () => {
    for (const ans of ["trade", "either"] as const) {
      const r = responseSchema.safeParse(payloadFor(ownerAnswers(loadWatchSurvey(), ans)).payload);
      expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
      if (r.success) expect(r.data).toMatchObject({ sell_answer: ans, trade_in: null, sell_min_pct: null });
    }
  });

  it("owner who answers 'yes' (sell_min_pct null)", () => {
    const { payload } = payloadFor(ownerAnswers(loadWatchSurvey(), "yes"));
    const r = responseSchema.safeParse(payload);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (!r.success) return;
    expect(r.data.sell_answer).toBe("yes");
    expect(r.data.sell_min_pct).toBeNull();
    expect(r.data.sell_offer).not.toBeNull();
  });

  it("non-owner: hidden answers are pruned and every sell_* field is null", () => {
    const api0 = loadWatchSurvey();
    // Start as an owner who answered the sell step, then switch to "None".
    const answers = { ...ownerAnswers(api0, "low"), owned_count: opt(api0, "owned_count", 0) };
    const { session, payload } = payloadFor(answers);
    expect(session.answers).not.toHaveProperty("brand");
    expect(session.answers).not.toHaveProperty("paid");
    expect(session.answers).not.toHaveProperty("sell_answer");
    const r = responseSchema.safeParse(payload);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (!r.success) return;
    expect(r.data.owned_count).toBe("None");
    expect(r.data.brand).toBeNull();
    expect(r.data.paid).toBeNull();
    expect(r.data.bought_when).toBeNull();
    expect(r.data.box_papers).toBeNull();
    expect(r.data.sold_before).toBeNull();
    expect(r.data.sell_offer).toBeNull();
    expect(r.data.sell_answer).toBeNull();
    expect(r.data.sell_min_pct).toBeNull();
    expect(r.data.trade_in).toBeNull();
    expect(r.data.sell_mode).toBeNull();
    expect(r.data.buy_test.length).toBeGreaterThan(0);
  });

  it("with WhatsApp number and consent", () => {
    const answers = { ...ownerAnswers(loadWatchSurvey(), "low"), whatsapp: { number: "9876543210", consent: true } };
    const { payload } = payloadFor(answers);
    const r = responseSchema.safeParse(payload);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (!r.success) return;
    expect(r.data.whatsapp).toBe("9876543210");
    expect(r.data.consent).toBe(true);
    expect(typeof r.data.consent_at).toBe("string");
  });

  it("also accepts the payload after a JSON round trip (as the API receives it)", () => {
    const { payload } = payloadFor(ownerAnswers(loadWatchSurvey(), "never"));
    expect(responseSchema.safeParse(JSON.parse(JSON.stringify(payload))).success).toBe(true);
  });
});

describe("responseSchema rejects bad input", () => {
  const base = () => payloadFor(ownerAnswers(loadWatchSurvey(), "low")).payload;

  function fieldErrors(input: unknown) {
    const r = responseSchema.safeParse(input);
    expect(r.success).toBe(false);
    return r.success ? {} : (z.flattenError(r.error).fieldErrors as Record<string, string[] | undefined>);
  }

  it("bad uuid", () => {
    expect(fieldErrors({ ...base(), id: "not-a-uuid" }).id).toBeDefined();
  });

  it("WhatsApp number without consent → error on consent", () => {
    const errs = fieldErrors({ ...base(), whatsapp: "9876543210", consent: false, consent_at: null });
    expect(errs.consent).toBeDefined();
  });

  it("bad phone numbers", () => {
    for (const whatsapp of ["12345", "5876543210", "98765432100", "98765abcde"]) {
      expect(fieldErrors({ ...base(), whatsapp }).whatsapp, whatsapp).toBeDefined();
    }
  });

  it("sell_answer that is not one of the five answers", () => {
    expect(fieldErrors({ ...base(), sell_answer: "maybe" }).sell_answer).toBeDefined();
  });

  it("buy_test answer that is not an option", () => {
    const p = base();
    const bt = (p.buy_test as Record<string, unknown>[]).map((b) => ({ ...b }));
    bt[0].answer = "certainly";
    expect(fieldErrors({ ...p, buy_test: bt }).buy_test).toBeDefined();
  });

  it("too many brands_wanted / unknown design / bad device", () => {
    expect(fieldErrors({ ...base(), brands_wanted: ["a", "b", "c", "d"] }).brands_wanted).toBeDefined();
    expect(fieldErrors({ ...base(), design: "Z" }).design).toBeDefined();
    expect(fieldErrors({ ...base(), device: "watch" }).device).toBeDefined();
  });

  it("missing required field", () => {
    const p = { ...base() } as Record<string, unknown>;
    delete p.consent;
    expect(fieldErrors(p).consent).toBeDefined();
  });
});

describe("src sanitising", () => {
  const base = () => payloadFor(ownerAnswers(loadWatchSurvey(), "yes")).payload;

  it("strips unsafe characters", () => {
    const r = responseSchema.safeParse({ ...base(), src: "ig<script>" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.src).toBe("igscript");
  });

  it("empty after cleaning → 'direct'", () => {
    const r = responseSchema.safeParse({ ...base(), src: "<>!!" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.src).toBe("direct");
  });

  it("keeps word characters and dashes", () => {
    const r = responseSchema.safeParse({ ...base(), src: "wa-group_2" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.src).toBe("wa-group_2");
  });
});

describe("progressSchema", () => {
  const good = () => ({
    id: crypto.randomUUID(),
    design: "C",
    src: "ig<x>",
    step: "you",
    at: new Date().toISOString(),
  });

  it("accepts a trackStep body and sanitises src", () => {
    const r = progressSchema.safeParse(good());
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.src).toBe("igx");
  });

  it("rejects bad step names, ids and timestamps", () => {
    expect(progressSchema.safeParse({ ...good(), step: "Bad Step" }).success).toBe(false);
    expect(progressSchema.safeParse({ ...good(), step: "x".repeat(25) }).success).toBe(false);
    expect(progressSchema.safeParse({ ...good(), id: "nope" }).success).toBe(false);
    expect(progressSchema.safeParse({ ...good(), at: "yesterday" }).success).toBe(false);
  });
});
