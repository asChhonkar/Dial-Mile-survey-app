import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { randomInt, randomUUID } from "node:crypto";
import { POST as postResponse } from "@/app/api/response/route";
import { POST as postProgress } from "@/app/api/progress/route";
import { GET as getHealth } from "@/app/api/health/route";
import { supabaseAdmin } from "@/lib/supabase";
import { hashIp } from "@/lib/guard";
import { loadWatchSurvey, optionValue, type WatchSurveyApi } from "@/lib/survey-def";
import { buyAnswers } from "../helpers/survey-answers";

// Integration tests for the public API (LOCAL-BUILD-PLAN.md §7.2), calling the
// route handlers directly against the real local Supabase.
// Every row created here has src = 'test' and is deleted in afterAll.

// `connection()` needs a Next request context, which Vitest does not provide.
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  connection: async () => {},
}));

// ---------- helpers ----------

const createdIds = new Set<string>();
const usedIpHashes = new Set<string>();
const RUN = randomInt(0, 256);
let ipCounter = 0;

/** Unique fake IP per call, randomised per run so old rate-limit rows never matter. */
function fakeIp(): string {
  ipCounter += 1;
  const ip = `10.${RUN}.${randomInt(0, 256)}.${ipCounter % 256}`;
  usedIpHashes.add(hashIp(ip));
  return ip;
}

function question(api: WatchSurveyApi, id: string) {
  for (const s of api.steps) for (const q of s.questions) if (q.id === id) return q;
  throw new Error(`question ${id} not found`);
}
function opt(api: WatchSurveyApi, id: string, i: number): string {
  const o = question(api, id).options?.[i];
  if (o === undefined) throw new Error(`question ${id} has no option ${i}`);
  return optionValue(o);
}

/** A real payload from survey-data.js buildPayload, tagged src = 'test'. */
function makePayload(over: Record<string, unknown> = {}): Record<string, unknown> {
  const api = loadWatchSurvey({ search: "?src=test" });
  const s = api.createSession("C");
  s.answers = {
    city: opt(api, "city", 1),
    age: opt(api, "age", 1),
    owned_count: opt(api, "owned_count", 1),
    brand: opt(api, "brand", 0),
    paid: 3,
    bought_when: opt(api, "bought_when", 1),
    box_papers: opt(api, "box_papers", 0),
    sold_before: opt(api, "sold_before", 1),
    sell_answer: "low",
    sell_min_pct: 3,
    sell_mode: opt(api, "sell_mode", 0),
    bought_used_before: opt(api, "bought_used_before", 1),
    budget: opt(api, "budget", 1),
    brands_wanted: [opt(api, "brands_wanted", 0), opt(api, "brands_wanted", 1)],
    buy_test: buyAnswers(api, opt(api, "budget", 1)),
    barriers: [opt(api, "barriers", 0), opt(api, "barriers", 1)],
    convince: [opt(api, "convince", 0), opt(api, "convince", 2), opt(api, "convince", 4)],
    channel: opt(api, "channel", 1),
    interest: opt(api, "interest", 0),
    whatsapp: { number: "9876543210", consent: true },
  };
  api.pruneHidden(s);
  s.lastStep = "done";
  const p = { ...api.buildPayload(s, true), ...over };
  expect(p.src).toBe("test");
  createdIds.add(String(p.id));
  return p;
}

function req(path: string, body: string, ip = fakeIp()): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body,
  });
}
const sendResponse = (body: unknown, ip?: string) =>
  postResponse(req("/api/response", typeof body === "string" ? body : JSON.stringify(body), ip));
const sendProgress = (body: unknown, ip?: string) =>
  postProgress(req("/api/progress", typeof body === "string" ? body : JSON.stringify(body), ip));

async function rowsById(id: string) {
  const { data, error } = await supabaseAdmin().from("responses").select("*").eq("id", id);
  if (error) throw new Error(error.message);
  return data;
}
async function progressRows(id: string) {
  const { data, error } = await supabaseAdmin().from("progress_events").select("*").eq("response_id", id);
  if (error) throw new Error(error.message);
  return data;
}

function progressBody(over: Record<string, unknown> = {}) {
  const id = randomUUID();
  createdIds.add(id);
  return { id, design: "C", src: "test", step: "you", at: new Date().toISOString(), ...over };
}

/** Run fn with an env var temporarily set. */
async function withEnv<T>(name: string, value: string, fn: () => Promise<T>): Promise<T> {
  const prev = process.env[name];
  process.env[name] = value;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env[name];
    else process.env[name] = prev;
  }
}

/** Import a route module with @/lib/supabase replaced by a fake client. */
async function importWithFakeSupabase<T>(path: string, client: unknown): Promise<T> {
  vi.resetModules();
  vi.doMock("@/lib/supabase", () => ({ supabaseAdmin: () => client }));
  return (await import(/* @vite-ignore */ path)) as T;
}

afterEach(() => {
  vi.doUnmock("@/lib/supabase");
  vi.resetModules();
});

afterAll(async () => {
  const db = supabaseAdmin();
  const ids = [...createdIds];
  // Only our own rows: src = 'test' and never demo rows.
  const r1 = await db.from("responses").delete().eq("src", "test").eq("is_demo", false);
  const r2 = await db.from("progress_events").delete().eq("src", "test").eq("is_demo", false);
  const r3 = ids.length
    ? await db.from("responses").delete().in("id", ids).eq("is_demo", false)
    : { error: null };
  const r4 = ids.length
    ? await db.from("progress_events").delete().in("response_id", ids).eq("is_demo", false)
    : { error: null };
  const keys = [...usedIpHashes].flatMap((h) => [`resp:${h}`, `prog:${h}`]);
  const r5 = await db.from("rate_limits").delete().in("key", keys);
  for (const r of [r1, r2, r3, r4, r5]) if (r.error) console.error("cleanup failed:", r.error.message);
});

// ---------- POST /api/response ----------

describe("POST /api/response", () => {
  it("stores a valid payload once with the right columns (is_demo forced false)", async () => {
    const ip = fakeIp();
    const p = makePayload({ is_demo: true });
    const res = await sendResponse(p, ip);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });

    const rows = await rowsById(String(p.id));
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.src).toBe("test");
    expect(row.design).toBe("C");
    expect(row.completed).toBe(true);
    expect(row.is_demo).toBe(false);
    expect(row.ip_hash).toBe(hashIp(ip));
    expect(row.country).toBeNull();
    expect(row.hp).toBe("");
    expect(row.city).toBe(p.city);
    expect(row.paid).toBe(p.paid);
    expect(row.sell_answer).toBe("low");
    expect(row.sell_min_pct).toBe(60);
    expect(row.sell_offer).toBe(p.sell_offer);
    expect(row.whatsapp).toBe("9876543210");
    expect(row.consent).toBe(true);
    expect(row.consent_at).not.toBeNull();
    expect(row.received_at).not.toBeNull();
    // text[] columns come back as arrays
    expect(row.brands_wanted).toEqual(p.brands_wanted);
    expect(row.barriers).toEqual(p.barriers);
    expect(row.convince).toEqual(p.convince);
    expect(Array.isArray(row.convince)).toBe(true);
    // jsonb buy_test: one object per watch shown for the budget
    expect((row.buy_test as unknown[]).length).toBeGreaterThan(0);
    expect(row.buy_test).toEqual(p.buy_test);
    for (const b of row.buy_test as Record<string, unknown>[]) {
      expect(Object.keys(b).sort()).toEqual(["answer", "new_price", "ref_price", "used_price", "watch_id"]);
    }
  });

  it("body over 20 KB → 400 bad_json, nothing stored", async () => {
    const p = makePayload({ pad: "x".repeat(21_000) });
    const res = await sendResponse(p);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ ok: false, error: "bad_json" });
    expect(await rowsById(String(p.id))).toHaveLength(0);
  });

  it("not JSON → 400 bad_json", async () => {
    for (const body of ["not json{", "", "42", "null"]) {
      const res = await sendResponse(body);
      expect(res.status, body).toBe(400);
      expect(await res.json()).toEqual({ ok: false, error: "bad_json" });
    }
  });

  it("honeypot filled → 200 {ok:true} and nothing stored", async () => {
    const p = makePayload({ hp: "Acme Pvt Ltd" });
    const res = await sendResponse(p);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await rowsById(String(p.id))).toHaveLength(0);
  });

  it("schema invalid → 422 with fields", async () => {
    const p = makePayload({ sell_answer: "maybe", device: "watch" });
    const res = await sendResponse(p);
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error).toBe("invalid");
    expect(json.fields.sell_answer).toBeDefined();
    expect(json.fields.device).toBeDefined();
    expect(await rowsById(String(p.id))).toHaveLength(0);

    const bad = await sendResponse({ ...makePayload(), id: "not-a-uuid" });
    expect(bad.status).toBe(422);
    expect((await bad.json()).fields.id).toBeDefined();
  });

  it("name and email are stored with the number; an email alone is stored too", async () => {
    const consent_at = new Date().toISOString();
    const full = makePayload({ contact_name: "Test Person", contact_email: "test.person@example.com" });
    expect((await sendResponse(full)).status).toBe(200);
    const [a] = await rowsById(String(full.id));
    expect(a).toMatchObject({ contact_name: "Test Person", contact_email: "test.person@example.com", whatsapp: "9876543210", consent: true });

    const emailOnly = makePayload({ whatsapp: null, contact_email: "Only.Email@Example.com", consent: true, consent_at });
    expect((await sendResponse(emailOnly)).status).toBe(200);
    const [b] = await rowsById(String(emailOnly.id));
    expect(b).toMatchObject({ contact_name: null, contact_email: "only.email@example.com", whatsapp: null, consent: true });
  });

  it("consent alone (no contact details) is stored with its time", async () => {
    const p = makePayload({ whatsapp: null });
    expect((await sendResponse(p)).status).toBe(200);
    const [r] = await rowsById(String(p.id));
    expect(r).toMatchObject({ whatsapp: null, contact_name: null, contact_email: null, consent: true });
    expect(r.consent_at).not.toBeNull();
  });

  it("no consent → 422 even with no contact details, nothing stored", async () => {
    const p = makePayload({ whatsapp: null, consent: false, consent_at: null });
    const res = await sendResponse(p);
    expect(res.status).toBe(422);
    expect((await res.json()).fields.consent).toBeDefined();
    expect(await rowsById(String(p.id))).toHaveLength(0);
  });

  it("trade-in answers are accepted by the database", async () => {
    for (const sell_answer of ["trade", "either"]) {
      const p = makePayload({ sell_answer, sell_min_pct: null });
      expect((await sendResponse(p)).status).toBe(200);
      expect((await rowsById(String(p.id)))[0].sell_answer).toBe(sell_answer);
    }
  });

  it("name or email without consent → 422 with fields.consent, nothing stored", async () => {
    const p = makePayload({ whatsapp: null, contact_name: "Test Person", consent: false, consent_at: null });
    const res = await sendResponse(p);
    expect(res.status).toBe(422);
    expect((await res.json()).fields.consent).toBeDefined();
    expect(await rowsById(String(p.id))).toHaveLength(0);

    const bad = makePayload({ contact_email: "not-an-email" });
    const res2 = await sendResponse(bad);
    expect(res2.status).toBe(422);
    expect((await res2.json()).fields.contact_email).toBeDefined();
    expect(await rowsById(String(bad.id))).toHaveLength(0);
  });

  it("WhatsApp number without consent → 422 with fields.consent", async () => {
    const p = makePayload({ whatsapp: "9876543210", consent: false, consent_at: null });
    const res = await sendResponse(p);
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(json).toMatchObject({ ok: false, error: "invalid" });
    expect(json.fields.consent).toBeDefined();
    expect(await rowsById(String(p.id))).toHaveLength(0);
  });

  it("rate limit → 429 after the limit, nothing stored for the blocked request", async () => {
    await withEnv("RATE_LIMIT_RESPONSES_PER_10MIN", "2", async () => {
      const ip = fakeIp();
      const [a, b, c] = [makePayload(), makePayload(), makePayload()];
      expect((await sendResponse(a, ip)).status).toBe(200);
      expect((await sendResponse(b, ip)).status).toBe(200);
      const blocked = await sendResponse(c, ip);
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toEqual({ ok: false, error: "rate_limited" });
      expect(await rowsById(String(c.id))).toHaveLength(0);
      // A different IP is not affected.
      const d = makePayload();
      expect((await sendResponse(d, fakeIp())).status).toBe(200);
    });
  });

  it("same id posted twice → one row, first write wins", async () => {
    const p = makePayload({ city: "Noida" });
    expect((await sendResponse(p)).status).toBe(200);
    const again = await sendResponse({ ...p, city: "Delhi" });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ ok: true });
    const rows = await rowsById(String(p.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].city).toBe("Noida");
  });

  it("DB returns an error → 500 {ok:false,error:'db'}", async () => {
    const fake = {
      rpc: async () => ({ data: true, error: null }),
      from: () => ({ upsert: async () => ({ error: { message: "down" } }) }),
    };
    const mod = await importWithFakeSupabase<typeof import("@/app/api/response/route")>(
      "@/app/api/response/route",
      fake
    );
    const res = await mod.POST(req("/api/response", JSON.stringify(makePayload())));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: "db" });
  });

  it("DB call throws (e.g. connection refused) → 500 {ok:false,error:'db'}", async () => {
    const fake = {
      rpc: () => Promise.reject(new TypeError("fetch failed")),
      from: () => ({ upsert: () => Promise.reject(new TypeError("fetch failed")) }),
    };
    const mod = await importWithFakeSupabase<typeof import("@/app/api/response/route")>(
      "@/app/api/response/route",
      fake
    );
    const res = await mod.POST(req("/api/response", JSON.stringify(makePayload())));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ ok: false, error: "db" });
  });
});

// ---------- POST /api/progress ----------

describe("POST /api/progress", () => {
  it("valid beacon → 204 and one row (is_demo false)", async () => {
    const b = progressBody({ is_demo: true });
    const res = await sendProgress(b);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    const rows = await progressRows(b.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ design: "C", src: "test", step: "you", is_demo: false });
  });

  it("repeat step → still one row; a new step adds one", async () => {
    const b = progressBody({ step: "own" });
    expect((await sendProgress(b)).status).toBe(204);
    expect((await sendProgress({ ...b, at: new Date().toISOString() })).status).toBe(204);
    expect(await progressRows(b.id)).toHaveLength(1);
    expect((await sendProgress({ ...b, step: "sell" })).status).toBe(204);
    expect(await progressRows(b.id)).toHaveLength(2);
  });

  it("invalid → 400 (bad step, bad id, not JSON, over 2 KB)", async () => {
    const b = progressBody();
    for (const body of [
      JSON.stringify({ ...b, step: "Bad Step" }),
      JSON.stringify({ ...b, id: "nope" }),
      "not json{",
      JSON.stringify({ ...b, pad: "x".repeat(2_100) }),
    ]) {
      const res = await sendProgress(body);
      expect(res.status, body.slice(0, 40)).toBe(400);
    }
    expect(await progressRows(b.id)).toHaveLength(0);
  });

  it("rate limit → 429", async () => {
    await withEnv("RATE_LIMIT_PROGRESS_PER_10MIN", "2", async () => {
      const ip = fakeIp();
      const b = progressBody();
      expect((await sendProgress({ ...b, step: "you" }, ip)).status).toBe(204);
      expect((await sendProgress({ ...b, step: "own" }, ip)).status).toBe(204);
      expect((await sendProgress({ ...b, step: "sell" }, ip)).status).toBe(429);
      expect(await progressRows(b.id)).toHaveLength(2);
    });
  });

  it("DB error or throw → 500", async () => {
    const failing = {
      rpc: async () => ({ data: true, error: null }),
      from: () => ({ upsert: async () => ({ error: { message: "down" } }) }),
    };
    let mod = await importWithFakeSupabase<typeof import("@/app/api/progress/route")>(
      "@/app/api/progress/route",
      failing
    );
    expect((await mod.POST(req("/api/progress", JSON.stringify(progressBody())))).status).toBe(500);

    const throwing = {
      rpc: () => Promise.reject(new TypeError("fetch failed")),
      from: () => ({ upsert: () => Promise.reject(new TypeError("fetch failed")) }),
    };
    mod = await importWithFakeSupabase<typeof import("@/app/api/progress/route")>(
      "@/app/api/progress/route",
      throwing
    );
    expect((await mod.POST(req("/api/progress", JSON.stringify(progressBody())))).status).toBe(500);
  });
});

// ---------- GET /api/health ----------

describe("GET /api/health", () => {
  it("DB up → 200 {ok:true, db:'up'}", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "up" });
  });

  it("DB error → 503 {ok:false, db:'down'}", async () => {
    const fake = {
      from: () => ({ select: () => ({ limit: async () => ({ error: { message: "down" } }) }) }),
    };
    const mod = await importWithFakeSupabase<typeof import("@/app/api/health/route")>(
      "@/app/api/health/route",
      fake
    );
    const res = await mod.GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, db: "down" });
  });

  it("DB throws → 503 {ok:false, db:'down'}", async () => {
    const fake = {
      from: () => ({ select: () => ({ limit: () => Promise.reject(new TypeError("fetch failed")) }) }),
    };
    const mod = await importWithFakeSupabase<typeof import("@/app/api/health/route")>(
      "@/app/api/health/route",
      fake
    );
    const res = await mod.GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, db: "down" });
  });
});
