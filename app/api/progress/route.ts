import { progressSchema } from "@/lib/schema";
import { supabaseAdmin } from "@/lib/supabase";
import {
  allow,
  clientIp,
  hashIp,
  progressLimit,
  RATE_WINDOW_SECONDS,
  readJson,
} from "@/lib/guard";

// POST /api/progress — drop-off beacon (WatchSurvey.trackStep, via sendBeacon).
// Source: SURVEY-SETUP-GUIDE.md §3.7, with LOCAL-BUILD-PLAN.md §7.2 changes:
// rate limit from env, is_demo forced to false, thrown DB errors answer 500.
export async function POST(req: Request) {
  const body = await readJson(req, 2_000);
  const parsed = progressSchema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });

  const ipHash = hashIp(clientIp(req));
  if (!(await allow(`prog:${ipHash}`, RATE_WINDOW_SECONDS, progressLimit()))) {
    return new Response(null, { status: 429 });
  }

  const { id, design, src, step, at } = parsed.data;
  try {
    const { error } = await supabaseAdmin()
      .from("progress_events")
      .upsert(
        { response_id: id, design, src, step, at, is_demo: false },
        // One row per session per step, even if the user goes Back and forward again.
        { onConflict: "response_id,step", ignoreDuplicates: true }
      );
    if (error) {
      console.error("insert progress failed:", error.message);
      return new Response(null, { status: 500 });
    }
  } catch (e) {
    console.error("insert progress failed:", e instanceof Error ? e.message : e);
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 204 });
}
