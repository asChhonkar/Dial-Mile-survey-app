import { connection } from "next/server";
import { localOnlyResponse } from "@/lib/local-only";
import { dbError, json } from "@/lib/analytics/http";
import { loadResponseDetail } from "@/lib/analytics/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/dashboard/responses/:id[?reveal=1]
// 400 for a non-uuid id, 404 when not found. WhatsApp masked unless reveal=1.
// The shared filters are not applied: an id is an exact lookup.
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const blocked = localOnlyResponse(request);
  if (blocked) return blocked;
  await connection();
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ error: "bad_id" }, 400);
  const reveal = new URL(request.url).searchParams.get("reveal") === "1";
  try {
    const detail = await loadResponseDetail(id.toLowerCase(), { reveal });
    if (!detail) return json({ error: "not_found" }, 404);
    return json(detail);
  } catch (e) {
    return dbError("dashboard/responses/[id]", e);
  }
}
