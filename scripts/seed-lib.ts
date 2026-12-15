/**
 * Pure demo-data generator (no database). Used by scripts/seed.ts and
 * tests/unit/seed.test.ts.
 *
 * Every completed response is built by SIMULATING THE REAL SURVEY: it loads
 * public/shared/survey-data.js through lib/survey-def.ts, creates a session,
 * walks the visible steps/questions in order, answers only from each
 * question's own options, calls pruneHidden after every answer, and finally
 * calls WatchSurvey.buildPayload. So every value matches the payload contract
 * and the showIf logic exactly. Only the timestamps are overridden afterwards
 * so the rows spread over the last 21 days.
 *
 * SYNTHETIC DEMO ROWS ONLY (is_demo = true). The real build serves Design C
 * alone (no design split test yet); ~20% of demo rows are tagged 'A' or 'D'
 * purely so the dashboard's Design filter visibly changes the numbers.
 */
import {
  loadWatchSurvey,
  optionValue,
  type SurveyQuestion,
  type SurveySession,
  type WatchSurveyApi,
} from "../lib/survey-def";

// ---------- types ----------

export type SurveyPayload = Record<string, unknown> & {
  id: string;
  design: string;
  src: string;
  started_at: string;
  submitted_at: string;
  owned_count: string | null;
  consent: boolean;
};

export interface SeedResponseRow extends SurveyPayload {
  received_at: string;
  ip_hash: string;
  country: null;
  is_demo: true;
}

export interface SeedProgressRow {
  response_id: string;
  design: string;
  src: string;
  step: string;
  at: string;
  received_at: string;
  is_demo: true;
}

export interface SeedDataset {
  responses: SeedResponseRow[];
  progress: SeedProgressRow[];
  /** Session ids that have progress events but no responses row. */
  abandonedIds: string[];
}

export interface SeedOptions {
  seed?: number;
  now?: Date;
  completed?: number;
  abandoned?: number;
  /** Path to survey-data.js (defaults to <cwd>/public/shared/survey-data.js). */
  surveyPath?: string;
}

export const DEFAULT_SEED = 20261213;
export const DAYS = 21;

// ---------- PRNG + helpers ----------

/** mulberry32: small, fast, seedable PRNG returning [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;

function int(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function chance(rng: Rng, p: number): boolean {
  return rng() < p;
}

function pick<T>(rng: Rng, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

/** Weighted pick from [value, weight] pairs. */
function weighted<T>(rng: Rng, pairs: readonly (readonly [T, number])[]): T {
  const total = pairs.reduce((s, [, w]) => s + Math.max(0, w), 0);
  let r = rng() * total;
  for (const [v, w] of pairs) {
    r -= Math.max(0, w);
    if (r < 0) return v;
  }
  return pairs[pairs.length - 1][0];
}

function hex(rng: Rng, n: number): string {
  let s = "";
  for (let i = 0; i < n; i++) s += Math.floor(rng() * 16).toString(16);
  return s;
}

/** RFC 4122 v4-shaped uuid from the seeded PRNG (reproducible ids). */
function uuid(rng: Rng): string {
  const h = hex(rng, 32).split("");
  h[12] = "4";
  h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const s = h.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC ms of 00:00 IST on the IST day containing `ms`. */
export function startOfIstDay(ms: number): number {
  return Math.floor((ms + IST_OFFSET_MS) / DAY_MS) * DAY_MS - IST_OFFSET_MS;
}

/** YYYY-MM-DD of the IST day containing `ms`. */
export function istDay(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// ---------- survey instances (one per viewport/src/UA combination) ----------

const MOBILE_UA = [
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0.0",
];
const TABLET_UA = [
  "Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
];
const DESKTOP_UA = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
];

const DEVICES: readonly (readonly [{ innerWidth: number; ua: string[] }, number])[] = [
  [{ innerWidth: 390, ua: MOBILE_UA }, 75], // mobile
  [{ innerWidth: 800, ua: TABLET_UA }, 10], // tablet
  [{ innerWidth: 1440, ua: DESKTOP_UA }, 15], // desktop
];

export const SEED_SRCS = [
  ["ig", 34],
  ["wa", 26],
  ["li", 12],
  ["reddit", 10],
  ["qr-meetup", 8],
  ["share", 10],
] as const;

const DESIGNS = [
  ["C", 80],
  ["A", 11],
  ["D", 9],
] as const;

// ---------- answer model ----------

interface Persona {
  owner: boolean;
}

const CITY_W: Record<string, number> = {
  Delhi: 30,
  Noida: 17,
  Gurugram: 18,
  "Ghaziabad / Faridabad": 10,
  "Another Indian city": 20,
  "Outside India": 5,
};
const AGE_W = [12, 38, 30, 14, 6];
const BRAND_W: Record<string, number> = {
  Tissot: 20,
  Seiko: 15,
  Citizen: 9,
  "Casio (G-Shock / Edifice premium)": 10,
  Rado: 8,
  Longines: 8,
  "TAG Heuer": 8,
  Omega: 7,
  Tudor: 3,
  Rolex: 5,
  Cartier: 3,
  Other: 4,
};
const BRAND_TIER: Record<string, [number, number]> = {
  // price paid range [lo, hi] in rupees by brand
  Tissot: [25_000, 110_000],
  Seiko: [15_000, 75_000],
  Citizen: [12_000, 60_000],
  "Casio (G-Shock / Edifice premium)": [10_000, 50_000],
  Other: [15_000, 120_000],
  Rado: [60_000, 250_000],
  Longines: [90_000, 300_000],
  "TAG Heuer": [110_000, 400_000],
  Omega: [250_000, 500_000],
  Tudor: [200_000, 450_000],
  Rolex: [400_000, 600_000],
  Cartier: [250_000, 600_000],
};
const OTHER_BRANDS = ["Hamilton", "Oris", "Fossil Automatic", "Frederique Constant", "Mido", "Titan Edge Ceramic"];
const BUDGET_W: Record<string, number> = {
  "Less than Rs 20k": 6,
  "Rs 20k – 50k": 18,
  "Rs 50k – 1 lakh": 32,
  "Rs 1 – 2 lakh": 25,
  "Rs 2 – 3 lakh": 8,
  "Rs 3 – 5 lakh": 5,
  "Rs 5 lakh +": 3,
  "Not planning to buy": 9,
};
const BUDGET_MAX: Record<string, number> = {
  "Less than Rs 20k": 20_000,
  "Rs 20k – 50k": 50_000,
  "Rs 50k – 1 lakh": 100_000,
  "Rs 1 – 2 lakh": 200_000,
  "Rs 2 – 3 lakh": 300_000,
  "Rs 3 – 5 lakh": 500_000,
  "Rs 5 lakh +": 5_000_000,
  "Not planning to buy": 40_000,
};
const WATCH_BASE_YES: Record<string, number> = {
  "seiko-5": 0.5, "prx-quartz": 0.48, "prx-powermatic": 0.46, hydroconquest: 0.34, "seamaster-300m": 0.3, speedmaster: 0.28,
};
const SELL_YES: Record<number, number> = { 85: 0.22, 100: 0.36, 115: 0.5 };
const BARRIER_W: Record<string, number> = {
  "Fear of fakes": 70,
  "Hidden damage or repairs": 45,
  "No warranty": 35,
  "Don’t trust online sellers": 30,
  "Prefer buying new": 18,
  "Price not low enough": 22,
  "Worried about a low offer": 15,
};
const CONVINCE_W: Record<string, number> = {
  "Watchmaker inspection report": 55,
  "Brand service-centre check": 45,
  "6-month warranty": 50,
  "7-day return": 30,
  "See it in person in NCR": 28,
  "Pay only after inspection": 35,
  "Buy-back guarantee": 15,
  "Reviews from real buyers": 20,
};

function opts(q: SurveyQuestion): string[] {
  return (q.options ?? []).map(optionValue);
}

/** Weighted pick restricted to the question's real options (unknown options get weight 1). */
function pickOption(rng: Rng, q: SurveyQuestion, w: Record<string, number> | number[] = {}): string {
  const o = opts(q);
  return weighted(
    rng,
    o.map((v, i) => [v, Array.isArray(w) ? (w[i] ?? 1) : (w[v] ?? 1)] as const)
  );
}

/** Fill a multi question via WatchSurvey.toggleMulti (respects max / exclusive). */
function pickMulti(
  rng: Rng,
  W: WatchSurveyApi,
  q: SurveyQuestion,
  count: number,
  w: Record<string, number>
): string[] {
  let cur: string[] = [];
  const pool = opts(q).filter((v) => v !== q.exclusive);
  for (let guard = 0; cur.length < count && guard < 50; guard++) {
    const remaining = pool.filter((v) => !cur.includes(v));
    if (!remaining.length) break;
    const choice = weighted(rng, remaining.map((v) => [v, w[v] ?? 5] as const));
    cur = W.toggleMulti(q, cur, choice);
  }
  return cur;
}

function sliderIndex(rng: Rng, q: SurveyQuestion, lo: number, hi: number, defaultP: number): number {
  const n = q.stops?.length ?? 1;
  if (q.defaultIndex != null && chance(rng, defaultP)) return q.defaultIndex;
  return Math.max(0, Math.min(n - 1, int(rng, lo, hi)));
}

function answerQuestion(
  rng: Rng,
  W: WatchSurveyApi,
  s: SurveySession,
  q: SurveyQuestion,
  p: Persona
): unknown {
  const a = s.answers;
  switch (q.id) {
    case "city":
      return pickOption(rng, q, CITY_W);
    case "age":
      return pickOption(rng, q, AGE_W);
    case "owned_count":
      return p.owner ? pickOption(rng, q, { None: 0, "1": 30, "2–3": 18, "4 or more": 7 }) : "None";
    case "brand":
      return pickOption(rng, q, BRAND_W);
    case "brand_other":
      return pick(rng, OTHER_BRANDS).slice(0, q.maxLength ?? 40);
    case "paid": {
      const [lo, hi] = BRAND_TIER[String(a.brand)] ?? [20_000, 150_000];
      // Slider position of a rupee amount; anything above the top stop lands on "5 lakh or more".
      const stops = q.stops ?? [];
      const at = (rs: number) => Math.max(0, stops.findIndex((v, i) => v >= rs || i === stops.length - 1));
      return sliderIndex(rng, q, at(lo), at(int(rng, lo, hi)), 0.1);
    }
    case "bought_when":
      return pickOption(rng, q, [18, 34, 22, 16, 10]);
    case "box_papers":
      return pickOption(rng, q, [52, 22, 16, 10]);
    case "sold_before":
      return pickOption(rng, q, { Yes: 24, No: 76 });
    case "sell_answer": {
      // Acceptance (sell / trade in / either) rises with the offer arm (35 → 45 → 55), plus per-person noise.
      const pYes = (SELL_YES[s.sellPct] ?? 0.33) + (rng() - 0.5) * 0.08;
      const r = rng();
      if (r < pYes) return weighted(rng, [["yes", 48], ["trade", 30], ["either", 22]] as const);
      if (r < pYes + 0.18) return "never";
      return "low";
    }
    case "sell_min_pct": {
      // Lowest acceptable % sits above the offer arm they turned down.
      const stops = q.stops ?? [];
      const offerPct = ((W.sellOffer(s) ?? 0) / (W.paidStops[Number(a.paid)] || 1)) * 100;
      const firstAbove = Math.max(0, stops.findIndex((v) => v > offerPct));
      if (q.defaultIndex != null && q.defaultIndex >= firstAbove && chance(rng, 0.3)) return q.defaultIndex;
      const span = stops.length - 1 - firstAbove;
      return firstAbove + Math.min(span, Math.floor(rng() * rng() * (span + 1)));
    }
    case "sell_mode":
      return pickOption(rng, q, [34, 46, 20]);
    case "bought_used_before":
      return pickOption(rng, q, p.owner ? { Yes: 28, No: 72 } : { Yes: 12, No: 88 });
    case "budget": {
      const w = { ...BUDGET_W };
      if (p.owner && (W.paidStops[Number(a.paid ?? 0)] ?? 0) >= 200_000) {
        w["Rs 2 – 3 lakh"] += 10;
        w["Rs 3 – 5 lakh"] += 8;
        w["Rs 5 lakh +"] += 5;
      }
      return pickOption(rng, q, w);
    }
    case "brands_wanted": {
      if (chance(rng, 0.07)) return undefined; // optional, sometimes skipped
      const budgetMax = BUDGET_MAX[String(a.budget)] ?? 100_000;
      const w: Record<string, number> = {
        Tissot: 30, Seiko: 22, Citizen: 10, "Casio (G-Shock / Edifice premium)": 9, Rado: 10,
        Longines: budgetMax >= 100_000 ? 22 : 8, "TAG Heuer": budgetMax >= 200_000 ? 20 : 7,
        Omega: budgetMax >= 300_000 ? 26 : 9, Tudor: budgetMax >= 300_000 ? 14 : 3,
        Rolex: budgetMax >= 500_000 ? 22 : 8, Cartier: budgetMax >= 300_000 ? 9 : 3,
        "Open to suggestions": 12,
      };
      return pickMulti(rng, W, q, weighted(rng, [[1, 25], [2, 40], [3, 35]] as const), w);
    }
    case "buy_test": {
      // Yes falls as the buy arm (used price) rises and for watches above the budget.
      const budgetMax = BUDGET_MAX[String(a.budget)] ?? 100_000;
      const armPenalty = ({ 85: 0, 100: 0.08, 115: 0.16 } as Record<number, number>)[s.buyPct] ?? 0.08;
      const [definitely, probably, maybe, no] = opts(q);
      const out: Record<string, string> = {};
      for (const row of W.buyRows(s)) {
        let pYes = (WATCH_BASE_YES[row.id] ?? 0.3) - armPenalty;
        if (row.usedPrice > budgetMax * 1.3) pYes *= 0.35;
        else if (row.usedPrice < budgetMax * 0.4) pYes *= 0.85;
        pYes = Math.max(0.02, pYes + (rng() - 0.5) * 0.1);
        const r = rng();
        // About 4 in 10 "would buy" answers are "definitely".
        out[row.id] = r < pYes ? (rng() < 0.4 ? definitely : probably) : r < pYes + 0.3 ? maybe : no;
      }
      return out;
    }
    case "barriers":
      if (q.exclusive && chance(rng, 0.07)) return W.toggleMulti(q, [], q.exclusive);
      return pickMulti(rng, W, q, weighted(rng, [[1, 30], [2, 42], [3, 28]] as const), BARRIER_W);
    case "convince":
      return pickMulti(rng, W, q, weighted(rng, [[1, 15], [2, 35], [3, 50]] as const), CONVINCE_W);
    case "channel":
      return pickOption(rng, q, [30, 34, 22, 6, 8]);
    case "interest":
      if (chance(rng, 0.12)) return undefined; // optional
      return pickOption(rng, q, p.owner ? [30, 22, 34, 14] : [52, 4, 14, 30]);
    case "whatsapp": {
      const pOpt = a.interest === "Just curious" ? 0.12 : a.interest == null ? 0.15 : 0.44;
      // Everyone ticks the compulsory consent box; only some leave a number.
      if (!chance(rng, pOpt)) return { number: "", consent: true };
      // Fake but valid-format numbers (^[6-9]\d{9}$): 99999 + 5 random digits.
      return { number: "99999" + String(int(rng, 0, 99999)).padStart(5, "0"), consent: true };
    }
    default:
      break;
  }
  // Generic fallback for any future question, still constrained to its options.
  switch (q.type) {
    case "single":
    case "offer":
      return pickOption(rng, q);
    case "multi":
      return pickMulti(rng, W, q, 1, {});
    case "slider":
      return sliderIndex(rng, q, 0, (q.stops?.length ?? 1) - 1, 0.3);
    default:
      return undefined;
  }
}

// ---------- one simulated session ----------

interface Simulated {
  payload: SurveyPayload;
  stepsReached: string[];
}

function simulate(rng: Rng, instance: (k: string, w: number, ua: string, src: string) => WatchSurveyApi): Simulated {
  const dev = weighted(rng, DEVICES);
  const ua = pick(rng, dev.ua);
  const src = weighted(rng, SEED_SRCS);
  const design = weighted(rng, DESIGNS);
  const W = instance(`${dev.innerWidth}|${src}|${ua}`, dev.innerWidth, ua, src);

  const s = W.createSession(design);
  // Arms: same uniform pick the survey does, but from the seeded PRNG (reproducible).
  s.sellPct = pick(rng, W.config.sellPctArms);
  s.buyPct = pick(rng, W.config.buyPctArms);
  s.id = uuid(rng);

  const persona: Persona = { owner: chance(rng, 0.57) };
  const stepsReached: string[] = [];
  for (let stepIdx = 0; ; stepIdx++) {
    const steps = W.visibleSteps(s.answers);
    if (stepIdx >= steps.length) break;
    const step = steps[stepIdx];
    stepsReached.push(step.id);
    s.lastStep = step.id;
    const done = new Set<string>();
    for (;;) {
      const q = W.visibleQuestions(step, s.answers).find((x) => !done.has(x.id));
      if (!q) break;
      done.add(q.id);
      const v = answerQuestion(rng, W, s, q, persona);
      if (v !== undefined) s.answers[q.id] = v;
      W.pruneHidden(s);
    }
  }
  s.honeypot = "";
  s.lastStep = "done"; // WatchSurvey.submit sets this before buildPayload
  const payload = W.buildPayload(s, true) as SurveyPayload;
  return { payload, stepsReached };
}

// ---------- timeline ----------

const HOUR_W = [
  2, 1, 0.5, 0.3, 0.3, 0.5, 1, 2, 3, 3.5, 3.5, 3.5, 4, 4.5, 4, 3.5, 3.5, 4, 5, 6, 7, 7.5, 6, 4,
];

function pickDurationSec(rng: Rng): number {
  const r = rng();
  if (r < 0.05) return int(rng, 22, 44); // speeders (quality flag)
  if (r < 0.1) return int(rng, 45, 89);
  if (r < 0.95) return Math.round(90 + 310 * Math.pow(rng(), 1.4)); // mostly 90–400 s
  return int(rng, 401, 900);
}

/** Pick a received_at (ms) in the last DAYS IST days, mild upward trend, never in the future. */
function pickReceivedAt(rng: Rng, nowMs: number): number {
  const today = startOfIstDay(nowMs);
  const elapsedFrac = (nowMs - today) / DAY_MS;
  const dayPairs: [number, number][] = [];
  for (let d = 0; d < DAYS; d++) {
    let w = 1 + (DAYS - 1 - d) * 0.06; // more recent days get more
    if (d === 0) w *= Math.max(0.35, elapsedFrac);
    dayPairs.push([d, w * (0.75 + 0.5 * mulberry32(d * 7919 + 13)())]); // stable per-day noise
  }
  const d = weighted(rng, dayPairs);
  const dayStart = today - d * DAY_MS;
  const limit = nowMs - 5_000;
  for (let tries = 0; tries < 20; tries++) {
    const hour = weighted(rng, HOUR_W.map((w, h) => [h, w] as const));
    const t = dayStart + hour * 3_600_000 + Math.floor(rng() * 3_600_000);
    if (t <= limit) return t;
  }
  return dayStart + Math.floor(rng() * Math.max(1, limit - dayStart));
}

// ---------- dataset ----------

const DROP_W: Record<string, number> = { you: 14, own: 26, sell: 22, buy: 20, trust: 11, contact: 7 };

export function generateSeed(options: SeedOptions = {}): SeedDataset {
  const rng = mulberry32(options.seed ?? DEFAULT_SEED);
  const nowMs = (options.now ?? new Date()).getTime();
  const nCompleted = options.completed ?? 300;
  const nAbandoned = options.abandoned ?? 120;

  const cache = new Map<string, WatchSurveyApi>();
  const instance = (key: string, innerWidth: number, userAgent: string, src: string) => {
    let W = cache.get(key);
    if (!W) {
      W = loadWatchSurvey({ path: options.surveyPath, innerWidth, userAgent, search: "?src=" + src });
      cache.set(key, W);
    }
    return W;
  };

  const iso = (ms: number) => new Date(ms).toISOString();
  const responses: SeedResponseRow[] = [];
  const progress: SeedProgressRow[] = [];

  /** One progress row per step, spaced through [startMs, endMs], monotonic. */
  const addProgress = (id: string, design: string, src: string, steps: string[], startMs: number, endMs: number) => {
    const span = Math.max(steps.length * 2_000, endMs - startMs);
    let prev = startMs;
    steps.forEach((step, i) => {
      const frac = i === 0 ? 0.005 + rng() * 0.01 : (i + rng() * 0.6) / (steps.length + 0.3);
      const at = Math.max(prev + 500, Math.min(endMs - 1_000, Math.round(startMs + span * frac)));
      const rec = Math.min(endMs, at + int(rng, 80, 1_500));
      prev = at;
      progress.push({ response_id: id, design, src, step, at: iso(at), received_at: iso(rec), is_demo: true });
    });
  };

  for (let i = 0; i < nCompleted; i++) {
    const { payload, stepsReached } = simulate(rng, instance);
    const received = pickReceivedAt(rng, nowMs);
    const submitted = received - int(rng, 0, 3_000);
    const started = submitted - pickDurationSec(rng) * 1_000;
    payload.started_at = iso(started);
    payload.submitted_at = iso(submitted);
    if (payload.consent) payload.consent_at = iso(submitted - int(rng, 5_000, 25_000));
    // Demo leads get obviously fake contact details, derived from the fake number: no extra
    // random draws, so every other value in the dataset stays what it was before these fields
    // existed. Same rule as the backfill in supabase/migrations/20261213120000_contact_details.sql.
    if (payload.consent && typeof payload.whatsapp === "string") {
      const tag = payload.whatsapp.slice(-5);
      payload.contact_name = `Demo Lead ${tag}`;
      payload.contact_email = Number(tag) % 3 === 0 ? null : `demo.lead${tag}@example.com`;
    }
    responses.push({ ...payload, received_at: iso(received), ip_hash: hex(rng, 32), country: null, is_demo: true });
    addProgress(payload.id, payload.design, payload.src, stepsReached, started, submitted);
  }

  // Duplicate-IP clusters: ~3 ip_hashes repeated 4–6 times on one IST day (fires the dup_ip flag).
  const byDay = new Map<string, SeedResponseRow[]>();
  for (const r of responses) {
    const k = istDay(Date.parse(r.received_at));
    byDay.set(k, [...(byDay.get(k) ?? []), r]);
  }
  const bigDays = [...byDay.entries()].filter(([, rows]) => rows.length >= 8).sort(([a], [b]) => (a < b ? 1 : -1));
  for (let c = 0; c < 3 && bigDays.length; c++) {
    const [, rows] = bigDays.splice(int(rng, 0, bigDays.length - 1), 1)[0];
    const ip = hex(rng, 32);
    const n = int(rng, 4, 6);
    const shuffled = [...rows].sort(() => rng() - 0.5);
    for (const r of shuffled.slice(0, n)) r.ip_hash = ip;
  }

  // Abandoned sessions: progress events for the first k steps only; no responses row.
  const abandonedIds: string[] = [];
  for (let i = 0; i < nAbandoned; i++) {
    const { payload, stepsReached } = simulate(rng, instance);
    const last = weighted(rng, stepsReached.map((st) => [st, DROP_W[st] ?? 5] as const));
    const k = stepsReached.indexOf(last) + 1;
    const end = pickReceivedAt(rng, nowMs);
    const start = end - k * int(rng, 15, 55) * 1_000;
    addProgress(payload.id, payload.design, payload.src, stepsReached.slice(0, k), start, end);
    abandonedIds.push(payload.id);
  }

  responses.sort((a, b) => a.received_at.localeCompare(b.received_at));
  return { responses, progress, abandonedIds };
}
