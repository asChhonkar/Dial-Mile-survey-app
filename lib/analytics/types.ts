/**
 * Dashboard data contract (LOCAL-BUILD-PLAN.md §7.3, §8.1).
 * Shared by lib/analytics (pure functions), the /api/dashboard/* routes and the
 * dashboard UI. Types only — safe to import from client components.
 *
 * Conventions:
 *  - Rates/percentages are FRACTIONS 0..1 (UI formats them), or null when the base is 0.
 *  - Days are IST calendar dates "YYYY-MM-DD" derived from received_at.
 *  - Nothing here may contain personal data except where explicitly marked (name, email, WhatsApp: masked by default).
 */

// ---------------- Filters ----------------
export type DemoMode = "include" | "exclude" | "only";

export interface DashboardFilters {
  from?: string; // YYYY-MM-DD (IST), inclusive
  to?: string; // YYYY-MM-DD (IST), inclusive
  src?: string;
  design?: string; // "A".."E"
  demo: DemoMode; // default "include"
}

// ---------------- Raw rows (DB → pure functions) ----------------
/** Price-test answers: definitely / probably since 2026-12-v4, yes until v3. */
export type BuyAnswer = "definitely" | "probably" | "yes" | "maybe" | "no";

/** yes = sell outright, trade = trade in, either = both fine, low = not at this price, never = keep it. */
export type SellAnswer = "yes" | "trade" | "either" | "low" | "never";

/** One completed response as read from v_responses (subset of columns). */
export interface ResponseRow {
  id: string;
  received_at: string; // ISO
  day: string; // IST date
  duration_sec: number | null;
  survey_version: string;
  design: string;
  src: string;
  device: string | null;
  sell_pct: number | null;
  buy_pct: number | null;
  city: string | null;
  age: string | null;
  owned_count: string | null;
  brand: string | null;
  paid: number | null;
  bought_when: string | null;
  box_papers: string | null;
  sold_before: string | null;
  sell_offer: number | null;
  sell_answer: SellAnswer | null;
  sell_min_pct: number | null;
  trade_in: string | null;
  sell_mode: string | null;
  bought_used_before: string | null;
  budget: string | null;
  brands_wanted: string[];
  buy_test: { watch_id: string; new_price: number; ref_price?: number | null; used_price: number; answer: BuyAnswer | null }[];
  barriers: string[];
  convince: string[];
  channel: string | null;
  interest: string | null;
  contact_name: string | null; // PERSONAL — same rule as whatsapp
  contact_email: string | null; // PERSONAL — same rule as whatsapp
  whatsapp: string | null; // PERSONAL — never leaves the server unmasked except reveal=1 / leads CSV
  consent: boolean;
  consent_at: string | null;
  ip_hash: string | null; // never sent to the browser
  is_demo: boolean;
}

/** One progress event (drop-off beacon). */
export interface ProgressRow {
  response_id: string;
  step: string;
  src: string;
  design: string;
  received_at: string; // ISO
  is_demo: boolean;
}

// ---------------- Survey metadata (from survey-data.js; passed into pure functions) ----------------
export interface SurveyMeta {
  surveyVersion: string;
  steps: { id: string; title: string; order: number; ownersOnly: boolean }[];
  /** question id → ordered option values (for stable chart ordering) */
  optionOrder: Record<string, string[]>;
  /** question id → { value → label } for offer/pricetest style options */
  optionLabels: Record<string, Record<string, string>>;
  questionLabels: Record<string, string>;
  paidStops: number[];
  sellMinStops: number[];
  sellPctArms: number[];
  buyPctArms: number[];
  buyWatches: { id: string; name: string; newPrice: number; refPrice: number }[];
  /**
   * ADDITIVE (4a): budget values for which the brands_wanted question is shown
   * (evaluated from its showIf). Base for the brandsWanted distribution.
   * When absent, the base falls back to respondents who answered.
   */
  brandsWantedBudgets?: string[];
}

// ---------------- Summary (GET /api/dashboard/summary) ----------------
export interface CountRow {
  key: string; // raw stored value
  label: string; // display label
  n: number;
  pct: number | null; // n / base
  // True when the stored value is not one of the survey's options (only set when
  // the distribution has a known option order). The AI snapshot folds these rows
  // so free text sent to the public API never reaches Claude.
  unlisted?: true;
}

export interface Distribution {
  base: number; // denominator used for pct (e.g. respondents who saw the question)
  rows: CountRow[];
}

export interface Kpis {
  completed: number;
  started: number; // distinct sessions with a progress event (step 1 reached)
  completionRate: number | null; // completed / started
  medianDurationSec: number | null;
  owners: number;
  ownersPct: number | null; // owners / completed
  sellOffered: number; // owners who answered the sell offer
  sellAccepted: number; // would sell, trade in, or either, at the amount shown
  sellAcceptRate: number | null; // sellAccepted / sellOffered
  consented: number; // ticked the consent box (compulsory since 2026-12-v3)
  optins: number; // people who consented AND left contact details
}

export interface GoalTracker {
  target: number; // 1000
  paceLow: number; // 800
  paceHigh: number; // 1000
  windowDays: number; // 30
  completed: number;
  firstDay: string | null; // first IST day with a completed response (in filter)
  daysElapsed: number; // inclusive, from firstDay to today IST, or to the `to` filter if earlier (>= 1 when firstDay set)
  /** expected cumulative completes by today to be on pace for paceLow / paceHigh */
  expectedByTodayLow: number;
  expectedByTodayHigh: number;
  projectedAt30: number | null; // completed / daysElapsed * windowDays
}

export interface DayPoint {
  day: string;
  completed: number;
  started: number;
}

/**
 * How many completed responses arrived with no progress event at all.
 * Progress beacons can be lost (ad blockers, tab closed early). A completed
 * response still counts as started, but an abandoned session whose beacons were
 * all lost is invisible, so a high share here means "started" is undercounted.
 */
export interface SignalCheck {
  completed: number; // completed responses in the slice
  withoutProgress: number; // of those, with no progress event in the slice
  share: number | null; // withoutProgress / completed
}

export interface FunnelStep {
  step: string; // step id, or "submitted"
  label: string;
  order: number;
  sessions: number;
  ownersOnly: boolean; // "Selling" is shown only to owners
  pctOfStart: number | null;
}

export interface SellArm {
  arm: number; // sell_pct (% of price paid offered)
  n: number; // answered the offer
  yes: number; // sell outright
  trade: number;
  either: number;
  low: number;
  never: number;
  accepted: number; // yes + trade + either
  rate: number | null; // accepted / n
  ciLow: number | null; // 95% Wilson interval
  ciHigh: number | null;
}

export interface BuyCell {
  watchId: string;
  watchName: string;
  newPrice: number; // India price on the survey's check date
  arm: number; // buy_pct: % of the estimated market price (refPrice) since 2026-12-v4
  refPrice: number;
  usedPrice: number;
  n: number;
  yes: number; // would buy: definitely + probably (+ yes before v4)
  definitely: number;
  maybe: number;
  no: number;
  unlisted?: true; // a watch or price level that is not in the current survey (see CountRow.unlisted)
}

export interface QualityFlags {
  speeders: number; // duration_sec < 45
  dupIp: number; // responses whose ip_hash has > 3 responses on the same IST day
  flagged: number; // responses with any flag
}

export interface DashboardSummary {
  generatedAt: string;
  today: string; // IST day at generation: the last per-day point is a partial day when it equals this
  filters: DashboardFilters;
  demoCount: number; // completed demo responses in the whole DB (drives the banner)
  demoInSlice: number; // completed demo responses among the rows matching the filters
  lastResponseAt: string | null; // latest received_at among responses matching filters
  kpis: Kpis;
  goal: GoalTracker;
  perDay: DayPoint[]; // continuous days (zeros filled)
  signalCheck: SignalCheck;
  funnel: FunnelStep[];
  sellArms: SellArm[];
  sellArmsTooFew: boolean; // any arm n < 30
  sellArmsEarlier: number; // answers at offer levels from earlier survey versions (not in sellArms)
  sellMinPct: Distribution; // "lowest you'd accept" (% of paid) among sell_answer = 'low'
  buyTest: BuyCell[];
  budget: Distribution;
  brandsOwned: Distribution;
  brandsWanted: Distribution; // pct of respondents who saw the question
  paid: Distribution; // keys are the lower bounds (rupees) of PAID_BANDS, as strings
  boxPapers: Distribution;
  soldBefore: Distribution;
  boughtUsedBefore: Distribution;
  sellAnswer: Distribution; // sell / trade in / either / not at this price / keep
  sellMode: Distribution;
  barriers: Distribution; // pct of respondents
  convince: Distribution; // pct of respondents
  channelPref: Distribution; // "Where would you prefer to deal?"
  interest: Distribution;
  srcChannel: Distribution; // traffic source (src)
  device: Distribution;
  city: Distribution;
  age: Distribution;
  quality: QualityFlags;
  options: { srcs: string[]; designs: string[] }; // for filter dropdowns (unfiltered)
  priceNote: string; // which prices are checked and which are test amounts
}

// ---------------- Responses (GET /api/dashboard/responses[/id]) ----------------
export type QualityFlag = "speeder" | "dup_ip";

export type ResponseSort =
  | "received_desc"
  | "received_asc"
  | "city"
  | "budget"
  | "src"
  | "duration_asc"
  | "duration_desc";

export interface ResponseListRow {
  id: string;
  receivedAt: string;
  src: string;
  design: string;
  device: string | null;
  city: string | null;
  age: string | null;
  owner: boolean;
  budget: string | null;
  sellAnswer: SellAnswer | null;
  consent: boolean;
  hasContact: boolean; // left a name, email or WhatsApp number
  consentAt: string | null;
  interest: string | null;
  nameMasked: string | null; // e.g. "R•••• S•••••"
  emailMasked: string | null; // e.g. "r•••••@g•••••.com"
  whatsappMasked: string | null; // e.g. "98xxxxxx12"
  durationSec: number | null;
  isDemo: boolean;
  flags: QualityFlag[];
}

export interface ResponsesPage {
  rows: ResponseListRow[];
  total: number;
  page: number; // 1-based
  pageSize: number; // <= 100
}

export interface AnswerItem {
  stepId: string;
  stepTitle: string;
  questionId: string;
  question: string; // label from survey-data.js
  answer: string; // option text(s), joined with ", " for multi; "—" when not answered
}

export interface ResponseDetail {
  id: string;
  receivedAt: string;
  submittedAt: string | null;
  startedAt: string | null;
  durationSec: number | null;
  src: string;
  design: string;
  device: string | null;
  surveyVersion: string;
  sellPct: number | null;
  buyPct: number | null;
  sellOffer: number | null;
  isDemo: boolean;
  flags: QualityFlag[];
  answers: AnswerItem[];
  buyTest: { watchId: string; watchName: string; newPrice: number; usedPrice: number; answer: string }[];
  contactName: string | null; // masked unless reveal=1
  contactEmail: string | null; // masked unless reveal=1
  whatsapp: string | null; // masked unless reveal=1
  whatsappRevealed: boolean; // true when all three contact fields above are unmasked
  consent: boolean;
  consentAt: string | null;
}

// ---------------- AI summary (GET/POST /api/dashboard/ai-summary) ----------------
export type Confidence = "high" | "medium" | "low";

export interface AiFinding {
  title: string;
  explanation: string;
  evidence: string[]; // exact numbers used
  confidence: Confidence;
}

export interface AiSummaryOutput {
  headline: string;
  findings: AiFinding[];
  caveats: string[];
  next_actions: string[];
  questions_to_investigate: string[];
}

export type AiStatus = "ok" | "error" | "mock";

export interface AiSummaryRecord {
  id: string;
  createdAt: string;
  filters: DashboardFilters;
  model: string | null;
  status: AiStatus;
  error: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  output: AiSummaryOutput | null;
}

export type AiMode = "live" | "mock" | "off";

export interface AiSummaryListResponse {
  enabled: boolean;
  mode: AiMode;
  model: string;
  summaries: AiSummaryRecord[]; // newest first
}

/** POST success: 200 { summary }. Errors: 409 {error:"ai_not_configured"}, 429 {error:"busy"}, 502 {error:string, summary} */
export interface AiSummaryPostResponse {
  summary: AiSummaryRecord;
}
