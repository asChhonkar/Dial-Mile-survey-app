import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "./supabase";

// Source: SURVEY-SETUP-GUIDE.md §3.6, with LOCAL-BUILD-PLAN.md §7.2 changes
// (local IP fallback, limits read from env).

/**
 * Client IP. On Vercel, x-forwarded-for is overwritten by the platform.
 * Locally there is no proxy header, so fall back to 127.0.0.1.
 */
export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for") ?? "";
  return xff.split(",")[0].trim() || req.headers.get("x-real-ip") || "127.0.0.1";
}

/** Salted hash so raw IPs are never stored. */
export function hashIp(ip: string): string {
  return createHash("sha256")
    .update(`${process.env.IP_HASH_SALT ?? ""}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}

function envInt(name: string, fallback: number): number {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const RATE_WINDOW_SECONDS = 600;
export const responsesLimit = () => envInt("RATE_LIMIT_RESPONSES_PER_10MIN", 30);
export const progressLimit = () => envInt("RATE_LIMIT_PROGRESS_PER_10MIN", 300);

/**
 * Fixed-window rate limit stored in Postgres. Returns true if allowed.
 * Fails open so a DB hiccup never loses a real response.
 */
export async function allow(key: string, windowSeconds: number, max: number): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin().rpc("hit_rate_limit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: max,
    });
    if (error) {
      console.error("rate limit check failed:", error.message);
      return true;
    }
    return data === true;
  } catch (e) {
    console.error("rate limit check failed:", e instanceof Error ? e.message : e);
    return true;
  }
}

/** Read a small JSON body. Returns null if too big or not JSON. */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  let text: string;
  try {
    text = await req.text();
  } catch {
    return null;
  }
  if (!text || Buffer.byteLength(text, "utf8") > maxBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
