import { connection } from "next/server";
import { localOnlyResponse } from "@/lib/local-only";
import { parseFilters, parseListParams } from "@/lib/analytics/filters";
import { dbError, json } from "@/lib/analytics/http";
import { loadResponsesPage } from "@/lib/analytics/server";

// GET /api/dashboard/responses?page=&pageSize=&q=&sort=&consent=1 + shared filters.
// WhatsApp is always masked here; ip_hash and the raw number never leave the server.
export async function GET(request: Request) {
  const blocked = localOnlyResponse(request);
  if (blocked) return blocked;
  await connection();
  const params = new URL(request.url).searchParams;
  try {
    return json(await loadResponsesPage(parseFilters(params), parseListParams(params)));
  } catch (e) {
    return dbError("dashboard/responses", e);
  }
}
