import { connection } from "next/server";
import { localOnlyResponse } from "@/lib/local-only";
import { buildExportCsv, exportFilename } from "@/lib/analytics/csv";
import { parseFilters } from "@/lib/analytics/filters";
import { dbError } from "@/lib/analytics/http";
import { loadExportRows, todayIst } from "@/lib/analytics/server";

// GET /api/dashboard/export?...filters[&pii=1]  (SURVEY-SETUP-GUIDE.md §7)
// Default file: NO name, email or whatsapp column (and never ip_hash / user_agent).
// pii=1: leads file, opted-in people only, with name, email, whatsapp + consent_at.
export async function GET(request: Request) {
  const blocked = localOnlyResponse(request);
  if (blocked) return blocked;
  await connection();
  const params = new URL(request.url).searchParams;
  const pii = params.get("pii") === "1";
  try {
    const rows = await loadExportRows(parseFilters(params), { pii });
    return new Response(buildExportCsv(rows, pii), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename(pii, todayIst())}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return dbError("dashboard/export", e);
  }
}
