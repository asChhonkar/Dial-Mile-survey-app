import "server-only";
/**
 * Server-side data access for the dashboard: reads v_responses and
 * progress_events with the filters applied (paging past Supabase's 1,000-row
 * cap, SURVEY-SETUP-GUIDE.md §7 fetchAll), then calls the pure functions in
 * aggregate.ts / detail.ts. Throws on DB errors; routes turn that into 500.
 *
 * Other agents import from here:
 *   loadSummary(filters)          (4c AI summary, dashboard pages)
 *   loadResponsesPage(filters, p) (Responses / Leads pages)
 *   loadResponseDetail(id, opts)  (drawer)
 *   loadExportRows(filters)       (CSV)
 */
import { supabaseAdmin } from "@/lib/supabase";
import { surveyDef } from "@/lib/survey-def";
import {
  addDays,
  buildSummary,
  dupIpIds,
  isLead,
  istDay,
  istDayStartIso,
  paginate,
  searchRows,
  sortRows,
  toListRow,
} from "./aggregate";
import { buildDetail, type DetailRow } from "./detail";
import type { ListParams } from "./filters";
import { surveyMeta } from "./meta";
import type { DashboardFilters, DashboardSummary, ProgressRow, ResponseDetail, ResponseRow, ResponsesPage } from "./types";

const PAGE = 1000;

/** Columns of ResponseRow (never user_agent; ip_hash only for dup detection, never sent out). */
export const RESPONSE_COLUMNS = [
  "id", "received_at", "day", "duration_sec", "survey_version", "design", "src", "device",
  "sell_pct", "buy_pct", "city", "age", "owned_count", "brand", "paid", "bought_when", "box_papers",
  "sold_before", "sell_offer", "sell_answer", "sell_min_pct", "trade_in", "sell_mode",
  "bought_used_before", "budget", "brands_wanted", "buy_test", "barriers", "convince", "channel",
  "interest", "contact_name", "contact_email", "whatsapp", "consent", "consent_at", "ip_hash", "is_demo",
].join(",");

const PROGRESS_COLUMNS = "response_id,step,src,design,received_at,is_demo";

// supabase-js builder generics get "excessively deep" with dynamic column
// lists; this minimal structural type (one cast in `query`) keeps tsc happy.
export type DbResult = { data: unknown; error: { message: string } | null };
interface Query extends PromiseLike<DbResult> {
  eq(column: string, value: unknown): Query;
  gte(column: string, value: unknown): Query;
  lte(column: string, value: unknown): Query;
  lt(column: string, value: unknown): Query;
  order(column: string, opts?: { ascending?: boolean }): Query;
  range(from: number, to: number): Query;
  limit(n: number): Query;
  maybeSingle(): PromiseLike<DbResult>;
}

function query(table: string, columns: string): Query {
  return supabaseAdmin().from(table).select(columns) as unknown as Query;
}

/** src / design / demo filters (shared by both tables). */
function applyCommon(q: Query, f: DashboardFilters): Query {
  if (f.src) q = q.eq("src", f.src);
  if (f.design) q = q.eq("design", f.design);
  if (f.demo === "exclude") q = q.eq("is_demo", false);
  if (f.demo === "only") q = q.eq("is_demo", true);
  return q;
}

/** v_responses: filter on the IST `day` column. */
function applyResponseFilters(q: Query, f: DashboardFilters): Query {
  q = applyCommon(q, f);
  if (f.from) q = q.gte("day", f.from);
  if (f.to) q = q.lte("day", f.to);
  return q;
}

/** progress_events: same IST day bounds on received_at (from 00:00 IST ≤ t < (to+1) 00:00 IST). */
function applyProgressFilters(q: Query, f: DashboardFilters): Query {
  q = applyCommon(q, f);
  if (f.from) q = q.gte("received_at", istDayStartIso(f.from));
  if (f.to) q = q.lt("received_at", istDayStartIso(addDays(f.to, 1)));
  return q;
}

/**
 * Pages through a query until an empty page comes back. Each page starts where
 * the last one ended, so this stays correct even if the API's row cap
 * (PostgREST max_rows) is ever set below PAGE.
 */
export async function fetchAll<T>(label: string, build: (from: number, to: number) => PromiseLike<DbResult>): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; ; ) {
    const { data, error } = await build(start, start + PAGE - 1);
    if (error) throw new Error(`${label}: ${error.message}`);
    const rows = (data ?? []) as T[];
    if (rows.length === 0) break;
    out.push(...rows);
    start += rows.length;
  }
  return out;
}

export async function fetchResponses(f: DashboardFilters, extra?: { leadsOnly?: boolean }): Promise<ResponseRow[]> {
  const rows = await fetchAll<ResponseRow>("v_responses", (a, b) => {
    const q = applyResponseFilters(query("v_responses", RESPONSE_COLUMNS), f);
    return q.order("received_at", { ascending: true }).order("id", { ascending: true }).range(a, b);
  });
  const out = rows.map(normaliseRow);
  return extra?.leadsOnly ? out.filter(isLead) : out;
}

export async function fetchProgress(f: DashboardFilters): Promise<ProgressRow[]> {
  return fetchAll<ProgressRow>("progress_events", (a, b) =>
    applyProgressFilters(query("progress_events", PROGRESS_COLUMNS), f)
      .order("received_at", { ascending: true })
      .order("id", { ascending: true })
      .range(a, b)
  );
}

interface GlobalRow {
  id: string;
  ip_hash: string | null;
  day: string;
  src: string;
  design: string;
  is_demo: boolean;
}

/**
 * Unfiltered facts over ALL completed responses: dup_ip ids (whole-set rule,
 * see aggregate.dupIpIds), demoCount (banner) and filter dropdown options.
 */
export async function fetchGlobal(): Promise<{ dupIds: Set<string>; demoCount: number; options: { srcs: string[]; designs: string[] } }> {
  const rows = await fetchAll<GlobalRow>("v_responses(global)", (a, b) =>
    query("v_responses", "id,ip_hash,day,src,design,is_demo")
      .order("received_at", { ascending: true })
      .order("id", { ascending: true })
      .range(a, b)
  );
  const srcs = [...new Set(rows.map((r) => r.src))].sort();
  const designs = [...new Set(rows.map((r) => r.design))].sort();
  return { dupIds: dupIpIds(rows), demoCount: rows.filter((r) => r.is_demo).length, options: { srcs, designs } };
}

/** Postgres arrays / jsonb arrive as arrays already; guard against nulls anyway. */
function normaliseRow<T extends ResponseRow>(r: T): T {
  return {
    ...r,
    brands_wanted: r.brands_wanted ?? [],
    barriers: r.barriers ?? [],
    convince: r.convince ?? [],
    buy_test: Array.isArray(r.buy_test) ? r.buy_test : [],
  };
}

// ---------------- exported loaders ----------------

/** Everything the Overview / Experiments / Market pages need. Imported by lib/ai (4c). */
export async function loadSummary(filters: DashboardFilters): Promise<DashboardSummary> {
  const [rows, progress, global] = await Promise.all([fetchResponses(filters), fetchProgress(filters), fetchGlobal()]);
  return buildSummary(rows, progress, surveyMeta(), {
    filters,
    demoCount: global.demoCount,
    options: global.options,
    dupIds: global.dupIds,
  });
}

/** Paged, searchable, sortable list. Contact details masked; no ip_hash / raw number. */
export async function loadResponsesPage(filters: DashboardFilters, p: ListParams): Promise<ResponsesPage> {
  const [rows, global] = await Promise.all([fetchResponses(filters, { leadsOnly: p.leadsOnly }), fetchGlobal()]);
  const matched = sortRows(searchRows(rows, p.q), p.sort, surveyMeta());
  return {
    rows: paginate(matched, p.page, p.pageSize).map((r) => toListRow(r, global.dupIds)),
    total: matched.length,
    page: p.page,
    pageSize: p.pageSize,
  };
}

/**
 * One completed response by id (filters intentionally NOT applied: an id is
 * an exact lookup; the drawer opens it from an already-filtered list).
 * Returns null when not found. reveal=true returns the real name, email and WhatsApp number.
 */
export async function loadResponseDetail(id: string, opts: { reveal: boolean }): Promise<ResponseDetail | null> {
  const { data, error } = await query("v_responses", `${RESPONSE_COLUMNS},started_at,submitted_at`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`v_responses(detail): ${error.message}`);
  if (!data) return null;
  const row = normaliseRow(data as unknown as DetailRow);
  // dup_ip with the same whole-set rule: > 3 completed responses from this ip_hash on this IST day.
  const dupIds = new Set<string>();
  if (row.ip_hash) {
    const same = await query("v_responses", "id").eq("ip_hash", row.ip_hash).eq("day", row.day).limit(1000);
    if (same.error) throw new Error(`v_responses(dup): ${same.error.message}`);
    const ids = ((same.data ?? []) as { id: string }[]).map((s) => ({ id: s.id, ip_hash: row.ip_hash, day: row.day }));
    for (const id2 of dupIpIds(ids)) dupIds.add(id2);
  }
  return buildDetail(row, surveyDef(), { dupIds, reveal: opts.reveal });
}

/** Rows for the CSV export (all export + leads columns; csv.ts picks which to write). */
export async function loadExportRows(filters: DashboardFilters, opts: { pii: boolean }): Promise<Record<string, unknown>[]> {
  const cols = [
    "id", "day", "received_at", "survey_version", "design", "src", "device", "duration_sec",
    "sell_pct", "buy_pct", "city", "age", "owned_count", "brand", "paid", "bought_when",
    "box_papers", "sold_before", "sell_offer", "sell_answer", "sell_min_pct", "trade_in",
    "sell_mode", "bought_used_before", "budget", "brands_wanted", "buy_test", "barriers",
    "convince", "channel", "interest", "consent", "country", "is_demo",
    ...(opts.pii ? ["contact_name", "contact_email", "whatsapp", "consent_at"] : []),
  ].join(",");
  return fetchAll<Record<string, unknown>>("v_responses(export)", (a, b) => {
    let q = applyResponseFilters(query("v_responses", cols), filters);
    if (opts.pii) q = q.eq("consent", true);
    return q.order("received_at", { ascending: true }).order("id", { ascending: true }).range(a, b);
  });
}

/** Today's IST date (for file names). */
export function todayIst(): string {
  return istDay(new Date());
}
