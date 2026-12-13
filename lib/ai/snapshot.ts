import type { DashboardSummary } from "@/lib/analytics/types";

/**
 * The aggregate snapshot sent to Claude (LOCAL-BUILD-PLAN.md §9).
 *
 * It is the /api/dashboard/summary object minus the filter-dropdown options and
 * minus anything personal. DashboardSummary should already hold aggregates only;
 * this module is a second, defensive line:
 *   - personal / identifying KEYS are dropped wherever they appear
 *     (whatsapp, phone, ip / ip_hash, user agent, response ids, free text, consent times);
 *   - personal-looking STRING VALUES are redacted (Indian mobile numbers, UUIDs,
 *     e-mail addresses, IPv4 addresses);
 *   - very long strings (possible free text) are cut to MAX_STRING characters.
 */
export type AiSnapshot = Omit<DashboardSummary, "options">;

const MAX_STRING = 300;
export const REDACTED = "[removed]";

/** Keys never sent to Claude, matched case-insensitively against the full key. */
const BLOCKED_KEY_PATTERNS: RegExp[] = [
  /whats_?app/i,
  /phone/i,
  /mobile/i,
  /e_?mail/i,
  /^ip$/i,
  /ip_?hash/i,
  /ip_?address/i,
  /user_?agent/i,
  /^ua$/i,
  /^id$/i,
  /^ids$/i,
  /response_?ids?$/i,
  /session_?ids?$/i,
  /free_?text/i,
  /comment/i,
  /^notes?_?text$/i,
  /consent_?at/i,
  /^rows_?raw$/i,
];

const PHONE_RE = /(?:\+?91[\s-]?)?\b[6-9]\d{9}\b/g;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const EMAIL_RE = /\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b/gi;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

export function isBlockedKey(key: string): boolean {
  return BLOCKED_KEY_PATTERNS.some((re) => re.test(key));
}

export function scrubString(s: string): string {
  let out = s
    .replace(UUID_RE, REDACTED)
    .replace(EMAIL_RE, REDACTED)
    .replace(IPV4_RE, REDACTED)
    .replace(PHONE_RE, REDACTED);
  if (out.length > MAX_STRING) out = `${out.slice(0, MAX_STRING)}…`;
  return out;
}

/** Deep copy with blocked keys removed and string values scrubbed. */
export function deepScrub(value: unknown): unknown {
  if (typeof value === "string") return scrubString(value);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(deepScrub);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (isBlockedKey(k)) continue;
    if (v === undefined || typeof v === "function") continue;
    out[k] = deepScrub(v);
  }
  return out;
}

export function buildSnapshot(summary: DashboardSummary): AiSnapshot {
  // Drop `options` (filter dropdown values) explicitly, then scrub the rest.
  const rest: Partial<DashboardSummary> = { ...summary };
  delete rest.options;
  return deepScrub(rest) as AiSnapshot;
}
