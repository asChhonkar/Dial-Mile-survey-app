/**
 * Query-param parsing for every /api/dashboard/* route (LOCAL-BUILD-PLAN.md §7.3).
 * Bad values are DROPPED (ignored), never errors.
 */
import { z } from "zod";
import type { DashboardFilters, DemoMode, ResponseSort } from "./types";

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });
const srcSchema = z.string().regex(/^[\w-]{1,40}$/);
const designSchema = z.string().regex(/^[A-E]$/);
const demoSchema = z.enum(["include", "exclude", "only"]);

function pick<T>(schema: z.ZodType<T>, raw: string | null): T | undefined {
  if (raw === null) return undefined;
  const r = schema.safeParse(raw.trim());
  return r.success ? r.data : undefined;
}

export function parseFilters(params: URLSearchParams): DashboardFilters {
  const f: DashboardFilters = { demo: (pick(demoSchema, params.get("demo")) ?? "include") as DemoMode };
  const from = pick(dateSchema, params.get("from"));
  const to = pick(dateSchema, params.get("to"));
  const src = pick(srcSchema, params.get("src"));
  const design = pick(designSchema, params.get("design"));
  if (from) f.from = from;
  if (to) f.to = to;
  if (src) f.src = src;
  if (design) f.design = design;
  return f;
}

export const RESPONSE_SORTS: readonly ResponseSort[] = [
  "received_desc",
  "received_asc",
  "city",
  "budget",
  "src",
  "duration_asc",
  "duration_desc",
];

export interface ListParams {
  page: number; // 1-based
  pageSize: number; // 1..100
  q?: string;
  sort: ResponseSort;
  leadsOnly: boolean; // consented AND left contact details
}

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

/** page / pageSize / q / sort / leads for GET /api/dashboard/responses. */
export function parseListParams(params: URLSearchParams): ListParams {
  const intOf = (raw: string | null): number | undefined => {
    if (raw === null || !/^\d{1,9}$/.test(raw.trim())) return undefined;
    return Number(raw.trim());
  };
  const page = Math.max(1, intOf(params.get("page")) ?? 1);
  const ps = intOf(params.get("pageSize"));
  const pageSize = ps === undefined ? DEFAULT_PAGE_SIZE : Math.min(MAX_PAGE_SIZE, Math.max(1, ps));
  const sortRaw = params.get("sort");
  const sort = sortRaw && (RESPONSE_SORTS as readonly string[]).includes(sortRaw) ? (sortRaw as ResponseSort) : "received_desc";
  const qRaw = (params.get("q") ?? "").trim().slice(0, 100);
  const out: ListParams = { page, pageSize, sort, leadsOnly: params.get("leads") === "1" };
  if (qRaw) out.q = qRaw;
  return out;
}
