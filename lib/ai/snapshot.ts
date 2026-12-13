import type { CountRow, DashboardSummary, Distribution } from "@/lib/analytics/types";

/**
 * The aggregate snapshot sent to Claude (LOCAL-BUILD-PLAN.md §9).
 *
 * It is the /api/dashboard/summary object minus the filter-dropdown options and
 * minus anything personal. DashboardSummary should already hold aggregates only;
 * this module is a second, defensive line:
 *   - personal / identifying KEYS are dropped wherever they appear
 *     (name, e-mail, whatsapp, phone, ip / ip_hash, user agent, response ids, free text, consent times);
 *   - personal-looking STRING VALUES are redacted (Indian mobile numbers, UUIDs,
 *     e-mail addresses, IPv4 addresses);
 *   - very long strings (possible free text) are cut to MAX_STRING characters;
 *   - answers that are not survey options (anyone can POST any text to the
 *     public API) are folded into one UNLISTED row, and buy-test cells for
 *     unknown watches are dropped, so their text never reaches Claude.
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
  /contact_?name/i,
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

// 10-digit Indian mobile, also with spaces/dashes inside and glued to letters
// ("ph9876543210", "98765 43210", "+91-98765-43210"); not part of a longer number.
const PHONE_RE = /(?<!\d)(?:\+?91[\s-]*)?[6-9](?:[\s-]*\d){9}(?!\d)/g;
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

export const UNLISTED_KEY = "unlisted";
export const UNLISTED_LABEL = "Answers that are not survey options";

function isDistribution(v: unknown): v is Distribution {
  return (
    typeof v === "object" && v !== null && !Array.isArray(v) &&
    typeof (v as Distribution).base === "number" && Array.isArray((v as Distribution).rows)
  );
}

/** Keeps the survey-option rows; folds every unlisted row into one count. */
export function foldUnlisted(d: Distribution): Distribution {
  const listed: CountRow[] = [];
  let n = 0;
  for (const r of d.rows) {
    if (r.unlisted) n += r.n;
    else listed.push({ key: r.key, label: r.label, n: r.n, pct: r.pct });
  }
  if (n > 0) listed.push({ key: UNLISTED_KEY, label: UNLISTED_LABEL, n, pct: d.base > 0 ? n / d.base : null });
  return { base: d.base, rows: listed };
}

export function buildSnapshot(summary: DashboardSummary): AiSnapshot {
  // Drop `options` (filter dropdown values) explicitly, fold non-option
  // answers, drop unknown watches, then scrub the rest.
  const rest: Record<string, unknown> = { ...summary };
  delete rest.options;
  for (const [k, v] of Object.entries(rest)) if (isDistribution(v)) rest[k] = foldUnlisted(v);
  rest.buyTest = summary.buyTest.filter((c) => !c.unlisted);
  return deepScrub(rest) as AiSnapshot;
}
