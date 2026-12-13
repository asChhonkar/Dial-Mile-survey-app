import { connection } from "next/server";
import { localOnlyResponse } from "@/lib/local-only";
import { parseFilters } from "@/lib/analytics/filters";
import { getAiConfig } from "@/lib/ai/config";
import { generateSummary, listSummaries } from "@/lib/ai/summary";
import type { AiSummaryListResponse, AiSummaryPostResponse } from "@/lib/analytics/types";

// GET  /api/dashboard/ai-summary        -> AiSummaryListResponse (newest first)
// POST /api/dashboard/ai-summary?<filters> -> 200 {summary} | 409 ai_not_configured | 429 busy | 502 {error, summary}
// Local only (LOCAL-BUILD-PLAN.md §7.6, §9).

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const blocked = localOnlyResponse(request);
  if (blocked) return blocked;
  await connection(); // always run per request (Cache Components would otherwise prerender)
  try {
    const cfg = getAiConfig();
    const body: AiSummaryListResponse = {
      enabled: cfg.enabled,
      mode: cfg.mode,
      model: cfg.model,
      summaries: await listSummaries(50),
    };
    return Response.json(body, { headers: NO_STORE });
  } catch (e) {
    console.error("ai-summary GET failed:", e instanceof Error ? e.message : e);
    return Response.json({ error: "internal" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  const blocked = localOnlyResponse(request);
  if (blocked) return blocked;
  try {
    const filters = parseFilters(new URL(request.url).searchParams);
    const result = await generateSummary(filters);
    switch (result.kind) {
      case "ok": {
        const body: AiSummaryPostResponse = { summary: result.summary };
        return Response.json(body, { headers: NO_STORE });
      }
      case "not_configured":
        return Response.json({ error: "ai_not_configured" }, { status: 409, headers: NO_STORE });
      case "busy":
        return Response.json({ error: "busy" }, { status: 429, headers: NO_STORE });
      case "error":
        return Response.json({ error: result.error, summary: result.summary }, { status: 502, headers: NO_STORE });
    }
  } catch (e) {
    console.error("ai-summary POST failed:", e instanceof Error ? e.message : e);
    return Response.json({ error: "internal" }, { status: 500, headers: NO_STORE });
  }
}
