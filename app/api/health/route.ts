import { connection } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/health — app + DB reachability.
export async function GET() {
  await connection(); // always run per request (Cache Components would otherwise prerender)
  try {
    const { error } = await supabaseAdmin()
      .from("responses")
      .select("id", { head: true, count: "exact" })
      .limit(1);
    if (error) throw new Error(error.message);
    return Response.json({ ok: true, db: "up" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("health: db check failed:", e instanceof Error ? e.message : e);
    return Response.json(
      { ok: false, db: "down" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
