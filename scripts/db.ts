/**
 * Supabase client for CLI scripts (seed / unseed).
 * lib/supabase.ts imports "server-only", which throws outside Next.js, so
 * scripts build their own client from .env.local here.
 */
import { config } from "dotenv";
import { resolve } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function fail(message: string): never {
  console.error(`\n[error] ${message}\n`);
  process.exit(1);
}

export function scriptClient(): SupabaseClient {
  config({ path: resolve(process.cwd(), ".env.local"), quiet: true });
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    fail("SUPABASE_URL or SUPABASE_SECRET_KEY is missing. Add them to .env.local (see `npm run db:status`).");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Fails the script with a clear message if the database can't be reached. */
export async function assertReachable(db: SupabaseClient): Promise<void> {
  try {
    const { error } = await db.from("responses").select("id", { count: "exact", head: true }).limit(1);
    if (error) throw new Error(error.message || JSON.stringify(error));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    fail(
      `Cannot reach the database at ${process.env.SUPABASE_URL} (${msg}).\n` +
        "        Is local Supabase running? Try `npm run db:start`, then `npm run db:status`."
    );
  }
}

/** Deletes every is_demo = true row from both tables. Never touches non-demo rows. */
export async function deleteDemoRows(db: SupabaseClient): Promise<{ responses: number; progress: number }> {
  const r = await db.from("responses").delete({ count: "exact" }).eq("is_demo", true);
  if (r.error) fail(`Deleting demo responses failed: ${r.error.message}`);
  const p = await db.from("progress_events").delete({ count: "exact" }).eq("is_demo", true);
  if (p.error) fail(`Deleting demo progress events failed: ${p.error.message}`);
  return { responses: r.count ?? 0, progress: p.count ?? 0 };
}
