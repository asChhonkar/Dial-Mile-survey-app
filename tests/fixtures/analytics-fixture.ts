/**
 * Small hand-made fixture for lib/analytics unit tests. Every expected number
 * in tests/unit/analytics.test.ts is counted by hand from these rows.
 */
import type { ProgressRow, ResponseRow } from "@/lib/analytics/types";

let n = 0;
/** Deterministic uuid-shaped id. */
export function fid(i: number): string {
  return `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
}

export function row(over: Partial<ResponseRow> = {}): ResponseRow {
  n += 1;
  return {
    id: fid(n),
    received_at: "2026-12-10T06:00:00.000Z", // 11:30 IST
    day: "2026-12-10",
    duration_sec: 200,
    survey_version: "2026-12-v1",
    design: "C",
    src: "ig",
    device: "mobile",
    sell_pct: null,
    buy_pct: 100,
    city: "Delhi",
    age: "25–34",
    owned_count: "None",
    brand: null,
    paid: null,
    bought_when: null,
    box_papers: null,
    sold_before: null,
    sell_offer: null,
    sell_answer: null,
    sell_min_pct: null,
    trade_in: null,
    sell_mode: null,
    bought_used_before: "No",
    budget: "Rs 50k – 1 lakh",
    brands_wanted: [],
    buy_test: [],
    barriers: ["Fear of fakes"],
    convince: ["6-month warranty"],
    channel: "Website",
    interest: null,
    contact_name: null,
    contact_email: null,
    whatsapp: null,
    consent: false,
    consent_at: null,
    ip_hash: null,
    is_demo: false,
    ...over,
  };
}

export function owner(over: Partial<ResponseRow> = {}): ResponseRow {
  return row({
    owned_count: "1",
    brand: "Seiko",
    paid: 50000,
    bought_when: "1–3 years ago",
    box_papers: "Both",
    sold_before: "No",
    sell_pct: 100,
    sell_offer: 22500,
    sell_answer: "yes",
    trade_in: "Maybe",
    sell_mode: "Not sure",
    ...over,
  });
}

/**
 * The fixture (6 completed responses):
 *  r1 owner, arm 100, yes,   duration 30 (speeder), Delhi,  src ig,  consent, ip A on 12-10
 *  r2 owner, arm 100, low (min 70), Noida, src wa, brand "Other: Fossil", ip A on 12-10
 *  r3 owner, arm 115, never, Delhi, src ig, ip A on 12-10
 *  r4 non-owner, Gurugram, src ig, budget "Not planning to buy", ip A on 12-10  → ip A has 4 on 12-10 → dup_ip ×4
 *  r5 non-owner, Delhi, src wa, day 12-12, duration null, brands_wanted [Tissot, Seiko], consent
 *  r6 owner, arm 85, yes, Noida, src li, day 12-12, duration 45 (NOT a speeder), ip B
 */
export function fixture(): ResponseRow[] {
  n = 0;
  const bt = (answers: ("yes" | "maybe" | "no" | null)[], pct = 100) =>
    [
      { watch_id: "prx-powermatic", new_price: 83500 },
      { watch_id: "seastar-1000", new_price: 95000 },
      { watch_id: "prospex-diver", new_price: 125000 },
      { watch_id: "seamaster", new_price: 550000 },
    ].map((w, i) => ({ ...w, used_price: Math.round((w.new_price * pct) / 100 / 500) * 500, answer: answers[i] ?? null }));
  return [
    owner({
      duration_sec: 30,
      consent: true,
      whatsapp: "9876543212",
      consent_at: "2026-12-10T06:00:00.000Z",
      ip_hash: "A",
      brands_wanted: ["Omega"],
      buy_test: bt(["yes", "maybe", "no", "no"]),
      interest: "Buyer",
    }),
    owner({
      sell_answer: "low",
      sell_min_pct: 70,
      city: "Noida",
      src: "wa",
      brand: "Other: Fossil",
      ip_hash: "A",
      received_at: "2026-12-10T07:00:00.000Z",
      buy_test: bt(["yes", "yes", "no", null]),
    }),
    owner({ sell_pct: 115, sell_answer: "never", ip_hash: "A", received_at: "2026-12-10T08:00:00.000Z", paid: 1000000, buy_test: bt(["no", "no", "no", "no"], 115), buy_pct: 115 }),
    row({ city: "Gurugram", budget: "Not planning to buy", ip_hash: "A", received_at: "2026-12-10T09:00:00.000Z", duration_sec: 300 }),
    row({
      src: "wa",
      day: "2026-12-12",
      received_at: "2026-12-12T05:00:00.000Z",
      duration_sec: null,
      brands_wanted: ["Tissot", "Seiko"],
      consent: true,
      whatsapp: "+91 99887 76655",
      consent_at: "2026-12-12T05:00:00.000Z",
      barriers: ["Fear of fakes", "No warranty"],
      convince: ["6-month warranty", "7-day return"],
      channel: "WhatsApp",
    }),
    owner({
      sell_pct: 85,
      city: "Noida",
      src: "li",
      day: "2026-12-12",
      received_at: "2026-12-12T06:00:00.000Z",
      duration_sec: 45,
      ip_hash: "B",
      brands_wanted: ["Omega", "Rolex"],
      device: "desktop",
    }),
  ];
}

/**
 * Progress: sessions r1..r6 all reached "you"; plus 2 abandoned sessions
 * (a1 reached you+own, a2 reached you only). Owners r1,r2,r3,r6 reached "sell".
 */
export function progressFixture(rows: ResponseRow[]): ProgressRow[] {
  const ev = (id: string, step: string, at: string): ProgressRow => ({
    response_id: id,
    step,
    src: "ig",
    design: "C",
    received_at: at,
    is_demo: false,
  });
  const out: ProgressRow[] = [];
  for (const r of rows) {
    const owners = r.owned_count !== "None";
    const steps = ["you", "own", ...(owners ? ["sell"] : []), "buy", "trust", "contact"];
    for (const s of steps) out.push(ev(r.id, s, r.received_at));
  }
  // abandoned, started on 12-11 IST (2026-12-10T20:00Z = 01:30 IST on 12-11)
  out.push(ev(fid(901), "you", "2026-12-10T20:00:00.000Z"), ev(fid(901), "own", "2026-12-10T20:01:00.000Z"));
  out.push(ev(fid(902), "you", "2026-12-11T04:00:00.000Z"));
  // unknown step ids are ignored by the funnel
  out.push(ev(fid(902), "intro", "2026-12-11T03:59:00.000Z"));
  return out;
}
