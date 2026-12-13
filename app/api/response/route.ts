import { NextResponse } from "next/server";
import { z } from "zod";
import { responseSchema } from "@/lib/schema";
import { supabaseAdmin } from "@/lib/supabase";
import {
  allow,
  clientIp,
  hashIp,
  readJson,
  RATE_WINDOW_SECONDS,
  responsesLimit,
} from "@/lib/guard";

// POST /api/response — final survey submission (WatchSurvey.submit).
// Source: SURVEY-SETUP-GUIDE.md §3.7, with LOCAL-BUILD-PLAN.md §7.2 changes:
// rate limit from env, is_demo forced to false, country null locally,
// and thrown DB errors (e.g. connection refused) also answer 500.
export async function POST(req: Request) {
  const body = await readJson(req, 20_000);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  // Honeypot: real people never see the hidden "company" field.
  // Answer 200 so the bot thinks it worked, but store nothing.
  const hp = (body as { hp?: unknown }).hp;
  if (typeof hp === "string" && hp.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  // is_demo is never accepted from the browser (zod strips unknown keys too).
  const rest = { ...(body as Record<string, unknown>) };
  delete rest.is_demo;

  const parsed = responseSchema.safeParse(rest);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "invalid", fields: z.flattenError(parsed.error).fieldErrors },
      { status: 422 }
    );
  }

  const ipHash = hashIp(clientIp(req));
  // Generous limit: many Indian mobile users share one carrier IP (CGNAT).
  if (!(await allow(`resp:${ipHash}`, RATE_WINDOW_SECONDS, responsesLimit()))) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  try {
    const { error } = await supabaseAdmin()
      .from("responses")
      .upsert(
        {
          ...parsed.data,
          hp: "",
          ip_hash: ipHash,
          // Set by Vercel in production; absent locally, so null.
          country: req.headers.get("x-vercel-ip-country"),
          is_demo: false,
        },
        // First write wins: a retry or replay with the same id cannot overwrite.
        { onConflict: "id", ignoreDuplicates: true }
      );
    if (error) {
      console.error("insert response failed:", error.message);
      return NextResponse.json({ ok: false, error: "db" }, { status: 500 });
    }
  } catch (e) {
    console.error("insert response failed:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ok: false, error: "db" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
