/**
 * Loads public/shared/survey-data.js (the generated copy of the master
 * ../survey-designs/shared/survey-data.js) inside Node, so the server, the
 * seed script and the tests use exactly the same questions, options, arms
 * and buildPayload as the browser. Never duplicate question text elsewhere.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

export type QuestionType = "single" | "multi" | "slider" | "text" | "offer" | "pricetest" | "phone";

export interface ValueOption {
  value: string;
  label: string;
}

export interface SurveyQuestion {
  id: string;
  type: QuestionType;
  label: string;
  required?: boolean;
  options?: (string | ValueOption)[];
  stops?: number[];
  max?: number;
  exclusive?: string;
  maxLength?: number;
  format?: string;
  /** Text questions only: how the browser input is set up. */
  inputType?: string;
  inputMode?: string;
  autocomplete?: string;
  placeholder?: string;
  defaultIndex?: number;
  lastStopSuffix?: string;
  /** Line shown just above the question; hint under its label. */
  lead?: string;
  help?: string;
  /** Slider only: label of the - / + buttons (e.g. "Rs 1,000"). */
  fineTune?: string;
  /** Phone question only: text beside the compulsory consent box. */
  consentLabel?: string;
  showIf?: (answers: Record<string, unknown>) => boolean;
}

export interface SurveyStep {
  id: string;
  title: string;
  intro: string;
  showIf?: (answers: Record<string, unknown>) => boolean;
  questions: SurveyQuestion[];
}

export interface BuyWatch {
  id: string;
  name: string;
  newPrice: number;
  /** Estimated pre-owned price in India for the card's standard condition (rupees). */
  refPrice: number;
  /** Where refPrice comes from. */
  basis?: string;
  /** Budget answers for which this watch is shown in the price test. */
  budgets: string[];
}

export interface SurveyConfig {
  surveyVersion: string;
  endpoint: string | null;
  progressEndpoint: string | null;
  sellPctArms: number[];
  buyPctArms: number[];
  buyWatches: BuyWatch[];
  sellResale: Record<string, number>;
  papersFactor: Record<string, number>;
  buyingMargin: number;
  buyStandard: string;
  buyFacts: string;
}

export interface SurveySession {
  id: string;
  design: string;
  surveyVersion: string;
  startedAt: string;
  src: string;
  sellPct: number;
  buyPct: number;
  answers: Record<string, unknown>;
  lastStep: string;
  honeypot?: string;
  consentAt?: string | null;
  offerPaid?: string | null;
  armsReused?: boolean;
}

export interface WatchSurveyApi {
  config: SurveyConfig;
  steps: SurveyStep[];
  paidStops: number[];
  createSession(designId: string): SurveySession;
  visibleSteps(answers: Record<string, unknown>): SurveyStep[];
  visibleQuestions(step: SurveyStep, answers: Record<string, unknown>): SurveyQuestion[];
  sellOffer(session: SurveySession): number | null;
  offerWatch(session: SurveySession): { brand: string | null; cost: string | null };
  buyRows(session: SurveySession): { id: string; name: string; newPrice: number; refPrice: number; usedPrice: number }[];
  /** Price-test answers that mean "would buy". */
  buyYes: string[];
  usedPrice(w: BuyWatch, pct: number): number;
  fairOffer(answers: Record<string, unknown>): number | null;
  sliderLabel(q: SurveyQuestion, index: number, session?: SurveySession): string;
  validate(q: SurveyQuestion, value: unknown, answers?: Record<string, unknown>): string | null;
  toggleMulti(q: SurveyQuestion, current: unknown, option: string): string[];
  pruneHidden(session: SurveySession): void;
  profile(session: SurveySession): { title: string; line: string; trustSignals: string[] };
  buildPayload(session: SurveySession, completed: boolean): Record<string, unknown>;
  formatRupees(n: number): string;
}

export interface LoadOptions {
  /** Path to survey-data.js. Defaults to <cwd>/public/shared/survey-data.js. */
  path?: string;
  /** Simulated viewport width (drives buildPayload's device class). */
  innerWidth?: number;
  /** Simulated location.search (drives getSrc). */
  search?: string;
  userAgent?: string;
  /** Simulated browser storage (tests of the kept price levels). Default: empty, nothing kept. */
  storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void };
}

/** Fresh, isolated instance of window.WatchSurvey (no caching: options differ per call). */
export function loadWatchSurvey(opts: LoadOptions = {}): WatchSurveyApi {
  // Default path is statically scoped (public/shared) so Turbopack's file tracing
  // doesn't pull the whole project into the server bundle; a custom path (tests
  // only) is opted out of tracing.
  const file = opts.path ?? join(process.cwd(), "public", "shared", "survey-data.js");
  const code = opts.path
    ? readFileSync(/*turbopackIgnore: true*/ opts.path, "utf8")
    : readFileSync(join(process.cwd(), "public", "shared", "survey-data.js"), "utf8");
  const fakeWindow: Record<string, unknown> = {
    innerWidth: opts.innerWidth ?? 390,
    location: { search: opts.search ?? "", hash: "" },
    navigator: { userAgent: opts.userAgent ?? "node" },
    crypto: globalThis.crypto,
    console: { info: () => undefined, log: () => undefined },
    localStorage: opts.storage ?? { getItem: () => null, setItem: () => undefined },
  };
  const context = vm.createContext({
    window: fakeWindow,
    URLSearchParams,
    Date,
    Math,
    JSON,
    Promise,
    Object,
    Array,
    String,
    Number,
    isNaN,
  });
  vm.runInContext(code, context, { filename: file });
  const api = fakeWindow.WatchSurvey as WatchSurveyApi | undefined;
  if (!api) throw new Error(`survey-def: ${file} did not define window.WatchSurvey`);
  return api;
}

let cached: WatchSurveyApi | null = null;

/** Shared read-only instance for labels (server pages / API routes). */
export function surveyDef(): WatchSurveyApi {
  if (!cached) cached = loadWatchSurvey();
  return cached;
}

export function optionValue(o: string | ValueOption): string {
  return typeof o === "string" ? o : o.value;
}

export function optionLabel(o: string | ValueOption): string {
  return typeof o === "string" ? o : o.label;
}

/** Flat map of question id → question, across all steps. */
export function questionMap(api: WatchSurveyApi = surveyDef()): Map<string, SurveyQuestion & { stepId: string }> {
  const m = new Map<string, SurveyQuestion & { stepId: string }>();
  for (const s of api.steps) for (const q of s.questions) m.set(q.id, { ...q, stepId: s.id });
  return m;
}
