/**
 * Pure aggregation: rows in, numbers out (LOCAL-BUILD-PLAN.md §7.3, §7.4, §8.1).
 * No I/O here. lib/analytics/server.ts fetches rows and calls these; unit tests
 * call them with hand-made fixtures.
 */
import { maskEmail, maskName, maskPhone } from "./mask";
import { median, ratio, wilson } from "./stats";
import type {
  BuyCell,
  CountRow,
  DashboardFilters,
  DashboardSummary,
  DayPoint,
  SignalCheck,
  Distribution,
  FunnelStep,
  GoalTracker,
  ProgressRow,
  QualityFlag,
  ResponseListRow,
  ResponseRow,
  ResponseSort,
  SellAnswer,
  SellArm,
  SurveyMeta,
} from "./types";

// ---------------- constants ----------------

export const SPEEDER_SEC = 45; // duration_sec < 45 → speeder (§7.4)
export const DUP_IP_MAX_PER_DAY = 3; // > 3 responses from one ip_hash on one IST day → dup_ip (§7.4)
export const TOO_FEW_N = 30; // sell arm n < 30 → "too few to compare" (§8.1)
export const GOAL = { target: 1000, paceLow: 800, paceHigh: 1000, windowDays: 30 } as const;
export const PRICE_NOTE = "New prices checked in India on 15 Dec 2026. Pre-owned prices and offers are tested around estimated market prices (mostly US evidence)";
/** Lower bounds (rupees) of the "price paid" chart bands. The slider moves in Rs 1,000 steps, far too fine to chart. */
export const PAID_BANDS = [10_000, 25_000, 50_000, 75_000, 100_000, 150_000, 200_000, 300_000, 400_000, 500_000] as const;
/** Same rule as the v_daily view and the survey's showIf: an owner owns something other than 'None'. */
export const NO_WATCH = "None";

// ---------------- days (IST) ----------------

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD of the IST calendar day containing the instant. */
export function istDay(at: Date | number | string): string {
  const ms = at instanceof Date ? at.getTime() : typeof at === "number" ? at : Date.parse(at);
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from a to b (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** ISO instant of 00:00 IST on the given day (for received_at range filters). */
export function istDayStartIso(day: string): string {
  return `${day}T00:00:00+05:30`;
}

// ---------------- owners / flags ----------------

export function isOwner(r: Pick<ResponseRow, "owned_count">): boolean {
  return r.owned_count !== null && r.owned_count !== undefined && r.owned_count !== NO_WATCH;
}

/**
 * dup_ip: ids of responses whose ip_hash has MORE THAN 3 responses on the same
 * IST day. DESIGN CHOICE: server.ts always calls this over the WHOLE completed
 * set (all of v_responses, unfiltered), so a response's flag never changes with
 * the dashboard filters, and the summary and the list always agree.
 */
export function dupIpIds(rows: readonly { id: string; ip_hash: string | null; day: string }[]): Set<string> {
  const groups = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.ip_hash) continue;
    const k = `${r.ip_hash}|${r.day}`;
    const g = groups.get(k);
    if (g) g.push(r.id);
    else groups.set(k, [r.id]);
  }
  const out = new Set<string>();
  for (const ids of groups.values()) if (ids.length > DUP_IP_MAX_PER_DAY) for (const id of ids) out.add(id);
  return out;
}

export function isSpeeder(durationSec: number | null | undefined): boolean {
  return typeof durationSec === "number" && durationSec < SPEEDER_SEC;
}

export function flagsFor(r: { id: string; duration_sec: number | null }, dupIds: ReadonlySet<string>): QualityFlag[] {
  const f: QualityFlag[] = [];
  if (isSpeeder(r.duration_sec)) f.push("speeder");
  if (dupIds.has(r.id)) f.push("dup_ip");
  return f;
}

// ---------------- distributions ----------------

/**
 * Counts values into a Distribution.
 * - `order`: survey option order. Every option appears (n may be 0), in that
 *   order; unknown values follow, by n desc. Without order: n desc, then key.
 * - `base`: denominator for pct (defaults to the number of rows that gave a value).
 */
export function distribution(
  values: readonly (string | null | undefined)[],
  opts: { order?: readonly string[]; labels?: Record<string, string>; base?: number } = {}
): Distribution {
  const counts = new Map<string, number>();
  let answered = 0;
  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    answered += 1;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return toDistribution(counts, opts.base ?? answered, opts.order, opts.labels);
}

/** Multi-select: each respondent counts once per option chosen; base = respondents (given). */
export function multiDistribution(
  lists: readonly (readonly string[])[],
  base: number,
  opts: { order?: readonly string[]; labels?: Record<string, string> } = {}
): Distribution {
  const counts = new Map<string, number>();
  for (const list of lists) for (const v of new Set(list)) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return toDistribution(counts, base, opts.order, opts.labels);
}

function toDistribution(
  counts: Map<string, number>,
  base: number,
  order?: readonly string[],
  labels?: Record<string, string>
): Distribution {
  const row = (key: string, n: number): CountRow => ({ key, label: labels?.[key] ?? key, n, pct: ratio(n, base) });
  const byNDesc = (a: [string, number], b: [string, number]) => b[1] - a[1] || a[0].localeCompare(b[0]);
  const rows: CountRow[] = [];
  if (order && order.length) {
    const known = new Set(order);
    for (const k of order) rows.push(row(k, counts.get(k) ?? 0));
    const extra = [...counts.entries()].filter(([k]) => !known.has(k)).sort(byNDesc);
    for (const [k, n] of extra) rows.push({ ...row(k, n), unlisted: true });
  } else {
    for (const [k, n] of [...counts.entries()].sort(byNDesc)) rows.push(row(k, n));
  }
  return { base, rows };
}

/** "Other: Fossil" (free-text brand) → "Other" for the brands-owned chart. */
export function brandBucket(brand: string | null): string | null {
  if (brand === null) return null;
  return /^Other:/.test(brand) ? "Other" : brand;
}

/** Rupees paid → key (lower bound) of its band. Below the first band counts in the first. */
export function paidBand(paid: number | null): string | null {
  if (paid === null) return null;
  let key: number = PAID_BANDS[0];
  for (const b of PAID_BANDS) if (paid >= b) key = b;
  return String(key);
}

const inr = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;
const PAID_BAND_LABELS: Record<string, string> = Object.fromEntries(
  PAID_BANDS.map((b, i) => [String(b), i === PAID_BANDS.length - 1 ? `${inr(b)} or more` : `${inr(b)} – ${inr(PAID_BANDS[i + 1] - 1)}`])
);

/** Someone we may contact: ticked consent and left at least one contact detail. */
export function isLead(r: Pick<ResponseRow, "consent" | "contact_name" | "contact_email" | "whatsapp">): boolean {
  return r.consent && hasContact(r);
}

export function hasContact(r: Pick<ResponseRow, "contact_name" | "contact_email" | "whatsapp">): boolean {
  return !!(r.whatsapp || r.contact_email || r.contact_name);
}

// ---------------- sell arms / buy test ----------------

/** Answers that accept the amount shown, whether as cash or as trade-in value. */
const ACCEPTS: ReadonlySet<SellAnswer> = new Set<SellAnswer>(["yes", "trade", "either"]);

/** Offer levels in the current survey only; answers at earlier levels are counted by sellArmsEarlier. */
export function sellArms(rows: readonly ResponseRow[], arms: readonly number[]): SellArm[] {
  const empty = () => ({ n: 0, yes: 0, trade: 0, either: 0, low: 0, never: 0, accepted: 0 });
  const m = new Map<number, ReturnType<typeof empty>>();
  for (const a of arms) m.set(a, empty());
  for (const r of rows) {
    if (r.sell_answer === null || r.sell_answer === undefined || r.sell_pct === null) continue;
    const c = m.get(r.sell_pct);
    if (!c) continue;
    c.n += 1;
    c[r.sell_answer] += 1;
    if (ACCEPTS.has(r.sell_answer)) c.accepted += 1;
    m.set(r.sell_pct, c);
  }
  return [...m.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([arm, c]) => {
      const ci = wilson(c.accepted, c.n);
      return { arm, ...c, rate: ratio(c.accepted, c.n), ciLow: ci.low, ciHigh: ci.high };
    });
}

export function sellArmsEarlier(rows: readonly ResponseRow[], arms: readonly number[]): number {
  return rows.filter((r) => r.sell_answer && r.sell_pct !== null && !arms.includes(r.sell_pct)).length;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** Used price exactly as survey-data.js usedPrice computes it: refPrice x arm, rounded, below new. */
export function usedPriceFor(w: { newPrice: number; refPrice: number }, arm: number): number {
  const v = (w.refPrice * arm) / 100;
  return Math.min(roundTo(v, v < 100_000 ? 500 : 1000), roundTo(w.newPrice * 0.95, 500));
}

/** Answers that mean "would buy" ('yes' until 2026-12-v3). */
const BUY_YES: ReadonlySet<string> = new Set(["definitely", "probably", "yes"]);

export function buyTest(rows: readonly ResponseRow[], meta: SurveyMeta): BuyCell[] {
  const key = (w: string, a: number) => `${w}|${a}`;
  const cells = new Map<string, BuyCell>();
  const watches = new Map(meta.buyWatches.map((w) => [w.id, w]));
  const currentArms = new Set(meta.buyPctArms);
  const ensure = (watchId: string, arm: number, seen?: { new_price: number; ref_price?: number | null; used_price: number }): BuyCell => {
    const k = key(watchId, arm);
    let c = cells.get(k);
    if (!c) {
      const w = watches.get(watchId);
      const current = !!w && currentArms.has(arm);
      c = {
        watchId,
        watchName: w?.name ?? watchId,
        newPrice: current ? w.newPrice : (seen?.new_price ?? w?.newPrice ?? 0),
        refPrice: current ? w.refPrice : (seen?.ref_price ?? 0),
        arm,
        // Earlier versions priced differently: show the price those people actually saw.
        usedPrice: current ? usedPriceFor(w, arm) : (seen?.used_price ?? 0),
        n: 0, yes: 0, definitely: 0, maybe: 0, no: 0,
      };
      if (!current) c.unlisted = true;
      cells.set(k, c);
    }
    return c;
  };
  for (const w of meta.buyWatches) for (const a of meta.buyPctArms) ensure(w.id, a);
  for (const r of rows) {
    if (r.buy_pct === null) continue;
    for (const bt of r.buy_test ?? []) {
      if (!bt || !bt.answer) continue;
      const c = ensure(bt.watch_id, r.buy_pct, bt);
      c.n += 1;
      if (BUY_YES.has(bt.answer)) c.yes += 1;
      if (bt.answer === "definitely") c.definitely += 1;
      if (bt.answer === "maybe" || bt.answer === "no") c[bt.answer] += 1;
    }
  }
  const watchOrder = new Map(meta.buyWatches.map((w, i) => [w.id, i]));
  return [...cells.values()].sort(
    (a, b) => (watchOrder.get(a.watchId) ?? 99) - (watchOrder.get(b.watchId) ?? 99) || a.arm - b.arm
  );
}

// ---------------- funnel / started / per day ----------------

/**
 * Funnel from progress_events: distinct sessions per survey step (survey order),
 * then "submitted" = completed responses. pctOfStart is relative to the first step.
 */
export function funnel(progress: readonly ProgressRow[], completed: number, meta: SurveyMeta): FunnelStep[] {
  const sessions = new Map<string, Set<string>>();
  for (const p of progress) {
    let s = sessions.get(p.step);
    if (!s) sessions.set(p.step, (s = new Set()));
    s.add(p.response_id);
  }
  const steps = [...meta.steps].sort((a, b) => a.order - b.order);
  const first = steps.length ? (sessions.get(steps[0].id)?.size ?? 0) : 0;
  const out: FunnelStep[] = steps.map((s) => {
    const n = sessions.get(s.id)?.size ?? 0;
    return { step: s.id, label: s.title, order: s.order, sessions: n, ownersOnly: s.ownersOnly, pctOfStart: ratio(n, first) };
  });
  out.push({
    step: "submitted",
    label: "Submitted",
    order: steps.length + 1,
    sessions: completed,
    ownersOnly: false,
    pctOfStart: ratio(completed, first),
  });
  return out;
}

/**
 * Started sessions: every session with ANY progress event, united with every
 * completed response id (so started >= completed even if beacons were lost).
 * Each session is dated by its earliest progress event, else its completion day.
 * Returns session id → IST day.
 */
export function startedSessions(rows: readonly ResponseRow[], progress: readonly ProgressRow[]): Map<string, string> {
  const firstAt = new Map<string, string>();
  for (const p of progress) {
    const prev = firstAt.get(p.response_id);
    if (!prev || Date.parse(p.received_at) < Date.parse(prev)) firstAt.set(p.response_id, p.received_at);
  }
  const out = new Map<string, string>();
  for (const [id, at] of firstAt) out.set(id, istDay(at));
  for (const r of rows) if (!out.has(r.id)) out.set(r.id, r.day);
  return out;
}

/** Completed responses that sent no progress event (see SignalCheck). */
export function signalCheck(rows: readonly Pick<ResponseRow, "id">[], progress: readonly Pick<ProgressRow, "response_id">[]): SignalCheck {
  const seen = new Set<string>();
  for (const p of progress) seen.add(p.response_id);
  let without = 0;
  for (const r of rows) if (!seen.has(r.id)) without += 1;
  return { completed: rows.length, withoutProgress: without, share: ratio(without, rows.length) };
}

/** Continuous IST days (zeros filled). Capped at 366 days, keeping the latest. */
export function perDay(
  rows: readonly ResponseRow[],
  started: ReadonlyMap<string, string>,
  filters: Pick<DashboardFilters, "from" | "to">,
  today: string
): DayPoint[] {
  const completedBy = new Map<string, number>();
  const startedBy = new Map<string, number>();
  for (const r of rows) completedBy.set(r.day, (completedBy.get(r.day) ?? 0) + 1);
  for (const d of started.values()) startedBy.set(d, (startedBy.get(d) ?? 0) + 1);
  const dataDays = [...completedBy.keys(), ...startedBy.keys()].sort();
  const maxData = dataDays[dataDays.length - 1];
  let start = filters.from ?? dataDays[0];
  if (!start) return [];
  // End: the `to` filter, but never past the latest of (today IST, last data day).
  const latest = maxData && maxData > today ? maxData : today;
  const end = filters.to && filters.to < latest ? filters.to : latest;
  if (end < start) return [];
  if (daysBetween(start, end) > 365) start = addDays(end, -365);
  const out: DayPoint[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    out.push({ day: d, completed: completedBy.get(d) ?? 0, started: startedBy.get(d) ?? 0 });
  }
  return out;
}

/**
 * Pace toward the goal. The window ends today, or at the `to` filter when that
 * is earlier, so a past date range shows the pace it actually had.
 */
export function goalTracker(rows: readonly ResponseRow[], today: string, to?: string): GoalTracker {
  const completed = rows.length;
  let firstDay: string | null = null;
  for (const r of rows) if (firstDay === null || r.day < firstDay) firstDay = r.day;
  const end = to && to < today ? to : today;
  const daysElapsed = firstDay ? Math.max(1, daysBetween(firstDay, end) + 1) : 0;
  const within = Math.min(daysElapsed, GOAL.windowDays);
  return {
    target: GOAL.target,
    paceLow: GOAL.paceLow,
    paceHigh: GOAL.paceHigh,
    windowDays: GOAL.windowDays,
    completed,
    firstDay,
    daysElapsed,
    expectedByTodayLow: Math.round((GOAL.paceLow * within) / GOAL.windowDays),
    expectedByTodayHigh: Math.round((GOAL.paceHigh * within) / GOAL.windowDays),
    projectedAt30: daysElapsed > 0 ? Math.round((completed / daysElapsed) * GOAL.windowDays) : null,
  };
}

// ---------------- summary ----------------

export interface SummaryOptions {
  filters: DashboardFilters;
  /** Completed demo responses in the whole DB (unfiltered). */
  demoCount: number;
  /** Distinct src / design values (unfiltered). */
  options: { srcs: string[]; designs: string[] };
  /** dup_ip ids computed over the whole set (see dupIpIds). Defaults to computing over `rows`. */
  dupIds?: ReadonlySet<string>;
  now?: Date;
}

/**
 * Builds the full DashboardSummary.
 * rows: completed responses (v_responses) matching the filters.
 * progress: progress_events matching the filters.
 */
export function buildSummary(
  rows: readonly ResponseRow[],
  progress: readonly ProgressRow[],
  meta: SurveyMeta,
  opts: SummaryOptions
): DashboardSummary {
  const now = opts.now ?? new Date();
  const today = istDay(now);
  const dupIds = opts.dupIds ?? dupIpIds(rows);
  const O = meta.optionOrder;
  const L = meta.optionLabels;

  const completed = rows.length;
  const started = startedSessions(rows, progress);
  const owners = rows.filter(isOwner);
  const offered = rows.filter((r) => r.sell_answer !== null && r.sell_answer !== undefined);
  const sellAccepted = offered.filter((r) => ACCEPTS.has(r.sell_answer!)).length;

  let lastResponseAt: string | null = null;
  for (const r of rows) if (lastResponseAt === null || Date.parse(r.received_at) > Date.parse(lastResponseAt)) lastResponseAt = r.received_at;

  const arms = sellArms(rows, meta.sellPctArms);

  // Multi-select bases: brands_wanted = respondents who SAW the question
  // (budget value for which its showIf is true); barriers / convince are
  // required, so base = respondents who answered them.
  const bwBudgets = meta.brandsWantedBudgets ? new Set(meta.brandsWantedBudgets) : null;
  const sawBrandsWanted = bwBudgets
    ? rows.filter((r) => r.budget !== null && bwBudgets.has(r.budget))
    : rows.filter((r) => (r.brands_wanted ?? []).length > 0);
  const answeredBarriers = rows.filter((r) => (r.barriers ?? []).length > 0);
  const answeredConvince = rows.filter((r) => (r.convince ?? []).length > 0);
  const lowRows = rows.filter((r) => r.sell_answer === "low");

  let speeders = 0;
  let dup = 0;
  let flagged = 0;
  for (const r of rows) {
    const s = isSpeeder(r.duration_sec);
    const d = dupIds.has(r.id);
    if (s) speeders += 1;
    if (d) dup += 1;
    if (s || d) flagged += 1;
  }

  const single = (q: keyof ResponseRow & string, vals: readonly ResponseRow[] = rows) =>
    distribution(
      vals.map((r) => r[q] as string | null),
      { order: O[q], labels: L[q] }
    );

  return {
    generatedAt: now.toISOString(),
    today,
    filters: opts.filters,
    demoCount: opts.demoCount,
    demoInSlice: rows.filter((r) => r.is_demo).length,
    lastResponseAt,
    kpis: {
      completed,
      started: started.size,
      completionRate: ratio(completed, started.size),
      medianDurationSec: median(rows.map((r) => r.duration_sec)),
      owners: owners.length,
      ownersPct: ratio(owners.length, completed),
      sellOffered: offered.length,
      sellAccepted,
      sellAcceptRate: ratio(sellAccepted, offered.length),
      consented: rows.filter((r) => r.consent).length,
      optins: rows.filter(isLead).length,
    },
    goal: goalTracker(rows, today, opts.filters.to),
    perDay: perDay(rows, started, opts.filters, today),
    signalCheck: signalCheck(rows, progress),
    funnel: funnel(progress, completed, meta),
    sellArms: arms,
    sellArmsTooFew: arms.some((a) => a.n < TOO_FEW_N),
    sellArmsEarlier: sellArmsEarlier(rows, meta.sellPctArms),
    sellMinPct: distribution(
      lowRows.map((r) => (r.sell_min_pct === null ? null : String(r.sell_min_pct))),
      { order: O["sell_min_pct"], labels: L["sell_min_pct"] }
    ),
    buyTest: buyTest(rows, meta),
    budget: single("budget"),
    brandsOwned: distribution(
      rows.map((r) => brandBucket(r.brand)),
      { order: O["brand"], labels: L["brand"] }
    ),
    brandsWanted: multiDistribution(
      sawBrandsWanted.map((r) => r.brands_wanted ?? []),
      sawBrandsWanted.length,
      { order: O["brands_wanted"], labels: L["brands_wanted"] }
    ),
    paid: distribution(
      rows.map((r) => paidBand(r.paid)),
      { order: PAID_BANDS.map(String), labels: PAID_BAND_LABELS }
    ),
    boxPapers: single("box_papers"),
    soldBefore: single("sold_before"),
    boughtUsedBefore: single("bought_used_before"),
    sellAnswer: single("sell_answer"),
    sellMode: single("sell_mode"),
    barriers: multiDistribution(
      answeredBarriers.map((r) => r.barriers),
      answeredBarriers.length,
      { order: O["barriers"], labels: L["barriers"] }
    ),
    convince: multiDistribution(
      answeredConvince.map((r) => r.convince),
      answeredConvince.length,
      { order: O["convince"], labels: L["convince"] }
    ),
    channelPref: single("channel"),
    interest: single("interest"),
    srcChannel: distribution(rows.map((r) => r.src)),
    device: distribution(rows.map((r) => r.device)),
    city: single("city"),
    age: single("age"),
    quality: { speeders, dupIp: dup, flagged },
    options: opts.options,
    priceNote: PRICE_NOTE,
  };
}

// ---------------- responses list ----------------

/** Case-insensitive search over city / brand / src / brands_wanted. */
export function searchRows<T extends Pick<ResponseRow, "city" | "brand" | "src" | "brands_wanted">>(
  rows: readonly T[],
  q: string | undefined
): T[] {
  const needle = (q ?? "").trim().toLowerCase();
  if (!needle) return rows.slice();
  return rows.filter((r) =>
    [r.city, r.brand, r.src, ...(r.brands_wanted ?? [])].some((v) => typeof v === "string" && v.toLowerCase().includes(needle))
  );
}

/** Stable sort. Nulls always last. budget follows the survey option order. */
export function sortRows(rows: readonly ResponseRow[], sort: ResponseSort, meta: SurveyMeta): ResponseRow[] {
  const budgetIdx = new Map((meta.optionOrder["budget"] ?? []).map((v, i) => [v, i]));
  const t = (r: ResponseRow) => Date.parse(r.received_at);
  const nullsLast = <V>(a: V | null, b: V | null, cmp: (x: V, y: V) => number) =>
    a === null && b === null ? 0 : a === null ? 1 : b === null ? -1 : cmp(a, b);
  const byNum = (x: number, y: number) => x - y;
  const byStr = (x: string, y: string) => x.localeCompare(y);
  const tiebreak = (a: ResponseRow, b: ResponseRow) => t(b) - t(a) || a.id.localeCompare(b.id);
  const cmp: Record<ResponseSort, (a: ResponseRow, b: ResponseRow) => number> = {
    received_desc: (a, b) => t(b) - t(a),
    received_asc: (a, b) => t(a) - t(b),
    city: (a, b) => nullsLast(a.city, b.city, byStr),
    src: (a, b) => byStr(a.src, b.src),
    budget: (a, b) =>
      nullsLast(
        a.budget === null ? null : (budgetIdx.get(a.budget) ?? 999),
        b.budget === null ? null : (budgetIdx.get(b.budget) ?? 999),
        byNum
      ),
    duration_asc: (a, b) => nullsLast(a.duration_sec, b.duration_sec, byNum),
    duration_desc: (a, b) => nullsLast(a.duration_sec, b.duration_sec, (x, y) => y - x),
  };
  return rows.slice().sort((a, b) => cmp[sort](a, b) || tiebreak(a, b));
}

/** Browser-safe list row: name, email and WhatsApp masked; no ip_hash, no raw contact details. */
export function toListRow(r: ResponseRow, dupIds: ReadonlySet<string>): ResponseListRow {
  return {
    id: r.id,
    receivedAt: r.received_at,
    src: r.src,
    design: r.design,
    device: r.device,
    city: r.city,
    age: r.age,
    owner: isOwner(r),
    budget: r.budget,
    sellAnswer: r.sell_answer,
    consent: r.consent,
    hasContact: hasContact(r),
    consentAt: r.consent_at,
    interest: r.interest,
    nameMasked: maskName(r.contact_name),
    emailMasked: maskEmail(r.contact_email),
    whatsappMasked: maskPhone(r.whatsapp),
    durationSec: r.duration_sec,
    isDemo: r.is_demo,
    flags: flagsFor(r, dupIds),
  };
}

export function paginate<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const start = (Math.max(1, page) - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}
