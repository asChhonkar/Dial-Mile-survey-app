import { connection } from "next/server";
import { localOnlyResponse } from "@/lib/local-only";
import { parseFilters } from "@/lib/analytics/filters";
import { dbError, json } from "@/lib/analytics/http";
import { loadSummary } from "@/lib/analytics/server";

// GET /api/dashboard/summary?from=&to=&src=&design=&demo=  (LOCAL-BUILD-PLAN.md §7.3)
export async function GET(request: Request) {
  const blocked = localOnlyResponse(request);
  if (blocked) return blocked;
  await connection(); // always run per request (Cache Components would otherwise prerender)
  const filters = parseFilters(new URL(request.url).searchParams);
  try {
    return json(await loadSummary(filters));
  } catch (e) {
    return dbError("dashboard/summary", e);
  }
}
