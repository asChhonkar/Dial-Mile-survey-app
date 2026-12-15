import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { GET as getSummary } from "@/app/api/dashboard/summary/route";
import { GET as getResponses } from "@/app/api/dashboard/responses/route";
import { GET as getDetail } from "@/app/api/dashboard/responses/[id]/route";
import { GET as getExport } from "@/app/api/dashboard/export/route";
import { supabaseAdmin } from "@/lib/supabase";
import type { DashboardSummary, ResponseDetail, ResponsesPage } from "@/lib/analytics/types";

// Integration tests for the dashboard API (LOCAL-BUILD-PLAN.md §7.3, §7.5),
// calling the route handlers directly against the real local Supabase.
//
// Isolation: other agents' tests and live browser sessions write to the same
// DB concurrently, so we never assert whole-table totals. Our rows use
// src = 'test', is_demo = false and a random IST day in 2001–2019 that nothing
// else uses; every query here filters on that window. afterAll deletes ONLY
// the ids created here. The 300 seeded demo rows are never touched.

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  connection: async () => {},
}));

// ---------- test data ----------

const YEAR = 2001 + randomInt(0, 19);
const MONTH = String(1 + randomInt(0, 12)).padStart(2, "0");
const DOM = 1 + randomInt(0, 27); // so DAY2 stays in the same month
const DAY = `${YEAR}-${MONTH}-${String(DOM).padStart(2, "0")}`;
const DAY2 = `${YEAR}-${MONTH}-${String(DOM + 1).padStart(2, "0")}`;
const WINDOW = `src=test&from=${DAY}&to=${DAY2}`;
const IP1 = randomBytes(16).toString("hex");
const IP2 = randomBytes(16).toString("hex");

const createdIds: string[] = [];
const ids = { t1: "", t2: "", t3: "", t4: "", t5: "", incomplete: "", bot: "", abandoned: "" };

/** UTC instant on an IST day at the given IST hour. */
function at(day: string, istHour: number, plusSec = 0): string {
  return new Date(Date.parse(`${day}T00:00:00+05:30`) + istHour * 3600_000 + plusSec * 1000).toISOString();
}

function responseRow(key: keyof typeof ids, over: Record<string, unknown>) {
  const id = randomUUID();
  ids[key] = id;
  createdIds.push(id);
  const received = (over.received_at as string) ?? at(DAY, 11);
  return {
    id,
    survey_version: "2026-12-v1",
    design: "C",
    src: "test",
    started_at: new Date(Date.parse(received) - 120_000).toISOString(),
    submitted_at: received,
    completed: true,
    last_step: "done",
    device: "mobile",
    sell_pct: null,
    buy_pct: 100,
    city: "Gurugram",
    age: "25–34",
    owned_count: "None",
    budget: "Rs 50k – 1 lakh",
    brands_wanted: [],
    buy_test: [],
    barriers: ["Fear of fakes"],
    convince: ["6-month warranty"],
    channel: "Website",
    consent: false,
    hp: "",
    is_demo: false,
    ...over,
    received_at: received,
  };
}

const OWNER = {
  owned_count: "1",
  brand: "Seiko",
  paid: 50000,
  bought_when: "1–3 years ago",
  box_papers: "Both",
  sold_before: "No",
  trade_in: "Maybe",
  sell_mode: "Not sure",
  bought_used_before: "No",
};

beforeAll(async () => {
  const rows = [
    responseRow("t1", {
      ...OWNER,
      city: "Delhi",
      sell_pct: 100,
      sell_offer: 22500,
      sell_answer: "yes",
      consent: true,
      whatsapp: "9876543212",
      consent_at: at(DAY, 11),
      ip_hash: IP1,
      brands_wanted: ["Omega", "Tissot"],
      buy_test: [
        { watch_id: "seiko-5", new_price: 35000, used_price: 23000, answer: "yes" },
        { watch_id: "prx-quartz", new_price: 44000, used_price: 28500, answer: "maybe" },
      ],
      received_at: at(DAY, 10),
    }),
    responseRow("t2", { ip_hash: IP1, received_at: at(DAY, 11) }),
    responseRow("t3", { ...OWNER, design: "A", sell_pct: 100, sell_offer: 22500, sell_answer: "low", sell_min_pct: 70, ip_hash: IP1, received_at: at(DAY, 12) }),
    responseRow("t4", { ip_hash: IP1, received_at: at(DAY, 13), whatsapp: null, consent: true, consent_at: at(DAY, 13) }),
    // DAY2: a speeder (20 s) who opted in
    {
      ...responseRow("t5", { consent: true, whatsapp: "9123456789", consent_at: at(DAY2, 9), ip_hash: IP2, received_at: at(DAY2, 9) }),
      started_at: at(DAY2, 9, -20),
    },
    // never counted: not completed / honeypot filled
    responseRow("incomplete", { completed: false, received_at: at(DAY, 14) }),
    responseRow("bot", { hp: "gotcha", received_at: at(DAY, 15) }),
  ];
  const ins = await supabaseAdmin().from("responses").insert(rows);
  if (ins.error) throw new Error(ins.error.message);

  ids.abandoned = randomUUID();
  createdIds.push(ids.abandoned);
  const ev = (id: string, step: string, receivedAt: string) => ({
    response_id: id,
    design: "C",
    src: "test",
    step,
    at: receivedAt,
    received_at: receivedAt,
    is_demo: false,
  });
  const progress = [
    ...[ids.t1, ids.t2, ids.t3, ids.t4].map((id) => ev(id, "you", at(DAY, 9))),
    ...[ids.t1, ids.t3].map((id) => ev(id, "sell", at(DAY, 9, 60))),
    ev(ids.t5, "you", at(DAY2, 8)),
    ev(ids.abandoned, "you", at(DAY, 8)),
    ev(ids.abandoned, "own", at(DAY, 8, 30)),
    // just before 00:00 IST of DAY: outside the window
    ev(ids.incomplete, "you", new Date(Date.parse(`${DAY}T00:00:00+05:30`) - 1000).toISOString()),
  ];
  const pIns = await supabaseAdmin().from("progress_events").insert(progress);
  if (pIns.error) throw new Error(pIns.error.message);
});

afterAll(async () => {
  if (!createdIds.length) return;
  const db = supabaseAdmin();
  const a = await db.from("progress_events").delete().in("response_id", createdIds);
  const b = await db.from("responses").delete().in("id", createdIds);
  if (a.error || b.error) throw new Error(a.error?.message ?? b.error?.message);
});

// ---------- helpers ----------

const url = (path: string, qs = "") => `http://localhost${path}${qs ? `?${qs}` : ""}`;

async function summary(qs: string): Promise<DashboardSummary> {
  const res = await getSummary(new Request(url("/api/dashboard/summary", qs)));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  return (await res.json()) as DashboardSummary;
}
async function list(qs: string): Promise<ResponsesPage> {
  const res = await getResponses(new Request(url("/api/dashboard/responses", qs)));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  return (await res.json()) as ResponsesPage;
}
async function detail(id: string, qs = "") {
  return getDetail(new Request(url(`/api/dashboard/responses/${id}`, qs)), { params: Promise.resolve({ id }) });
}
async function exportCsv(qs: string) {
  const res = await getExport(new Request(url("/api/dashboard/export", qs)));
  // Read bytes: Response.text() would silently strip the BOM we want to check.
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  return { res, bytes, text, lines: (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).split("\r\n").filter(Boolean) };
}

// ---------- tests ----------

describe("GET /api/dashboard/summary", () => {
  it("counts only our completed, non-bot rows in the window", async () => {
    const s = await summary(WINDOW);
    expect(s.kpis.completed).toBe(5);
    expect(s.kpis.started).toBe(6); // t1..t5 + abandoned
    expect(s.kpis.completionRate).toBeCloseTo(5 / 6, 10);
    expect(s.kpis.owners).toBe(2);
    expect(s.kpis.optins).toBe(2);
    expect(s.kpis.consented).toBe(3); // t4 ticked the box but left no details
    expect(s.kpis.sellOffered).toBe(2);
    expect(s.kpis.sellAccepted).toBe(1);
    expect(s.kpis.medianDurationSec).toBe(120);
    expect(s.filters).toEqual({ src: "test", from: DAY, to: DAY2, demo: "include" });
    expect(s.lastResponseAt && Date.parse(s.lastResponseAt)).toBe(Date.parse(at(DAY2, 9)));
  });

  it("filters change counts (date, design)", async () => {
    expect((await summary(`src=test&from=${DAY}&to=${DAY}`)).kpis.completed).toBe(4);
    expect((await summary(`src=test&from=${DAY2}&to=${DAY2}`)).kpis.completed).toBe(1);
    expect((await summary(`${WINDOW}&design=A`)).kpis.completed).toBe(1);
    expect((await summary(`${WINDOW}&design=C`)).kpis.completed).toBe(4);
    // bad filter values are ignored, not errors
    const bad = await summary(`${WINDOW}&design=ZZ&demo=nope`);
    expect(bad.kpis.completed).toBe(5);
    expect(bad.filters.demo).toBe("include");
  });

  it("funnel, per-day series, sell arms, flags", async () => {
    const s = await summary(WINDOW);
    const step = (id: string) => s.funnel.find((f) => f.step === id)!;
    expect(step("you").sessions).toBe(6);
    expect(step("own").sessions).toBe(1);
    expect(step("sell")).toMatchObject({ sessions: 2, ownersOnly: true });
    expect(step("submitted").sessions).toBe(5);
    expect(s.funnel.map((f) => f.step)).toEqual(["you", "own", "sell", "buy", "trust", "contact", "submitted"]);
    expect(s.perDay.slice(0, 2)).toEqual([
      { day: DAY, completed: 4, started: 5 },
      { day: DAY2, completed: 1, started: 1 },
    ]);
    const arm45 = s.sellArms.find((a) => a.arm === 100)!;
    expect(arm45).toMatchObject({ n: 2, yes: 1, low: 1, never: 0, rate: 0.5 });
    expect(arm45.ciLow).toBeCloseTo(0.09453, 5);
    expect(s.sellArmsTooFew).toBe(true);
    // 4 responses from IP1 on DAY → all 4 dup_ip; t5 is the only speeder
    expect(s.quality).toEqual({ speeders: 1, dupIp: 4, flagged: 5 });
    expect(s.city.rows.find((r) => r.key === "Delhi")!.n).toBe(1);
    expect(s.brandsWanted.rows.find((r) => r.key === "Omega")).toMatchObject({ n: 1, pct: 0.2 });
    expect(s.buyTest.find((c) => c.watchId === "prx-quartz" && c.arm === 100)).toMatchObject({ n: 1, maybe: 1 });
  });

  it("filter options and demoCount are unfiltered", async () => {
    const s = await summary(WINDOW);
    expect(s.options.srcs).toContain("test");
    expect(s.options.srcs).toContain("ig"); // from the seeded demo rows, outside our filter
    expect(s.options.designs).toContain("A");
    expect(s.demoCount).toBeGreaterThan(0);
  });

  it("demo=only / demo=exclude", async () => {
    expect((await summary(`${WINDOW}&demo=only`)).kpis.completed).toBe(0);
    expect((await summary(`${WINDOW}&demo=exclude`)).kpis.completed).toBe(5);
    // Whole DB: demo=only counts exactly the demo rows (concurrent writers only add non-demo rows).
    const only = await summary("demo=only");
    expect(only.kpis.completed).toBe(only.demoCount);
    expect(only.demoCount).toBeGreaterThan(0);
    const excl = await summary("demo=exclude");
    expect(excl.kpis.completed).toBeGreaterThanOrEqual(5);
  });
});

describe("GET /api/dashboard/responses", () => {
  it("lists our rows, masked, with flags; never ip_hash or raw numbers", async () => {
    const p = await list(WINDOW);
    expect(p.total).toBe(5);
    expect(p).toMatchObject({ page: 1, pageSize: 25 });
    expect(p.rows.map((r) => r.id)).toEqual([ids.t5, ids.t4, ids.t3, ids.t2, ids.t1]); // received_desc
    const t1 = p.rows.find((r) => r.id === ids.t1)!;
    expect(t1.whatsappMasked).toBe("98xxxxxx12");
    expect(t1.flags).toEqual(["dup_ip"]);
    expect(t1.owner).toBe(true);
    expect(p.rows.find((r) => r.id === ids.t5)!.flags).toEqual(["speeder"]);
    const raw = JSON.stringify(p);
    expect(raw).not.toContain("9876543212");
    expect(raw).not.toContain("9123456789");
    expect(raw).not.toContain("ip_hash");
    expect(raw).not.toContain(IP1);
  });

  it("q search, leads=1, sort, paging", async () => {
    expect((await list(`${WINDOW}&q=dElHi`)).rows.map((r) => r.id)).toEqual([ids.t1]);
    expect((await list(`${WINDOW}&q=omega`)).rows.map((r) => r.id)).toEqual([ids.t1]); // brands_wanted
    expect((await list(`${WINDOW}&q=seiko`)).total).toBe(2); // brand of t1 and t3
    const leads = await list(`${WINDOW}&leads=1`);
    expect(leads.rows.map((r) => r.id).sort()).toEqual([ids.t1, ids.t5].sort());
    expect((await list(`${WINDOW}&sort=received_asc`)).rows[0].id).toBe(ids.t1);
    expect((await list(`${WINDOW}&sort=duration_asc`)).rows[0].id).toBe(ids.t5);
    const page3 = await list(`${WINDOW}&pageSize=2&page=3`);
    expect(page3).toMatchObject({ total: 5, page: 3, pageSize: 2 });
    expect(page3.rows).toHaveLength(1);
    expect((await list(`${WINDOW}&pageSize=1000`)).pageSize).toBe(100);
    expect((await list(`${WINDOW}&demo=only`)).total).toBe(0);
  });

  it("demo=exclude drops seeded rows; demo=only shows only them", async () => {
    const excl = await list("demo=exclude&pageSize=100");
    expect(excl.rows.every((r) => !r.isDemo)).toBe(true);
    const only = await list("demo=only&pageSize=100");
    expect(only.total).toBeGreaterThan(0);
    expect(only.rows.length).toBeGreaterThan(0);
    expect(only.rows.every((r) => r.isDemo)).toBe(true);
    const s = await summary("demo=only");
    expect(only.total).toBe(s.demoCount);
  });
});

describe("GET /api/dashboard/responses/[id]", () => {
  it("maps labels; masked by default", async () => {
    const res = await detail(ids.t1);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const d = (await res.json()) as ResponseDetail;
    const a = (q: string) => d.answers.find((x) => x.questionId === q)!;
    expect(a("city")).toMatchObject({ question: "Where do you live?", answer: "Delhi", stepTitle: "About you" });
    expect(a("sell_answer").answer).toBe("Sell it for this amount");
    expect(a("paid").answer).toBe("Rs 50,000");
    expect(a("brands_wanted").answer).toBe("Omega, Tissot");
    expect(a("interest").answer).toBe("—");
    expect(d.buyTest[0]).toMatchObject({ watchName: "Seiko 5 Sports automatic", answer: "Yes" });
    expect(d.whatsapp).toBe("98xxxxxx12");
    expect(d.whatsappRevealed).toBe(false);
    expect(d.flags).toEqual(["dup_ip"]);
    expect(d.durationSec).toBe(120);
    expect(JSON.stringify(d)).not.toContain("9876543212");
    expect(JSON.stringify(d)).not.toContain(IP1);
  });

  it("reveal=1 returns the real number", async () => {
    const d = (await (await detail(ids.t1, "reveal=1")).json()) as ResponseDetail;
    expect(d.whatsapp).toBe("9876543212");
    expect(d.whatsappRevealed).toBe(true);
  });

  it("speeder flag on the detail too", async () => {
    const d = (await (await detail(ids.t5)).json()) as ResponseDetail;
    expect(d.flags).toEqual(["speeder"]);
    expect(d.answers.map((x) => x.questionId)).not.toContain("sell_answer"); // non-owner
  });

  it("404 for unknown / incomplete / bot ids, 400 for a non-uuid", async () => {
    const nf = await detail(randomUUID());
    expect(nf.status).toBe(404);
    expect(await nf.json()).toEqual({ error: "not_found" });
    expect((await detail(ids.incomplete)).status).toBe(404);
    expect((await detail(ids.bot)).status).toBe(404);
    const bad = await detail("not-a-uuid");
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "bad_id" });
    expect((await detail("1' or '1'='1")).status).toBe(400);
  });
});

describe("GET /api/dashboard/export", () => {
  it("default CSV: no whatsapp column, our 5 rows, BOM, headers", async () => {
    const { res, bytes, text, lines } = await exportCsv(WINDOW);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="survey-responses-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 BOM
    const header = lines[0].split(",");
    for (const c of ["whatsapp", "consent_at", "ip_hash", "user_agent"]) expect(header).not.toContain(c);
    expect(header).toContain("id");
    expect(lines).toHaveLength(1 + 5);
    expect(text).not.toContain("9876543212");
    expect(text).not.toContain(IP1);
    expect(text).not.toContain(ids.incomplete);
  });

  it("pii=1: leads file with whatsapp, opted-in rows only", async () => {
    const { res, text, lines } = await exportCsv(`${WINDOW}&pii=1`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/filename="survey-leads-\d{4}-\d{2}-\d{2}\.csv"/);
    const header = lines[0].split(",");
    expect(header).toContain("whatsapp");
    expect(header).toContain("consent_at");
    expect(lines).toHaveLength(1 + 2);
    expect(header.slice(-2)).toEqual(["whatsapp", "consent_at"]);
    // whatsapp is the second-to-last cell (buy_test JSON earlier in the row contains quoted commas)
    const line = (id: string) => lines.find((l) => l.startsWith(`${id},`))!;
    expect(line(ids.t1)).toMatch(/,9876543212,[^,]+$/);
    expect(line(ids.t5)).toMatch(/,9123456789,[^,]+$/);
    expect(text).not.toContain(ids.t2);
  });

  it("export respects filters", async () => {
    expect((await exportCsv(`${WINDOW}&design=A`)).lines).toHaveLength(2);
    expect((await exportCsv(`${WINDOW}&demo=only`)).lines).toHaveLength(1); // header only
  });
});
