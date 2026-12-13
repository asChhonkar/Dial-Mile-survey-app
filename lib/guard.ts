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

/**
 * Salted hash so raw IPs are never stored. Throws when IP_HASH_SALT is missing:
 * an unsalted hash of an IPv4 address is easy to reverse, so refuse to store one.
 */
export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt) throw new Error("IP_HASH_SALT is not set (see .env.example)");
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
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

/**
 * Read a small JSON body. Returns null if too big or not JSON. The size is
 * checked before buffering: a declared Content-Length over the limit is
 * refused at once, and the stream is cancelled as soon as it passes the limit.
 */
export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (!req.body) return null;
  let text: string;
  try {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    text = Buffer.concat(chunks).toString("utf8");
  } catch {
    return null;
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
