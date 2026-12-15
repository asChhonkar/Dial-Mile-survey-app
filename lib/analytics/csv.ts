/**
 * CSV export helpers, ported from SURVEY-SETUP-GUIDE.md §7
 * (formula-injection guard, RFC 4180 quoting, UTF-8 BOM, CRLF).
 */
import { isLead } from "./aggregate";

/** Columns of the default export: NO name, email, whatsapp, consent_at, ip_hash or user_agent. */
export const EXPORT_COLUMNS = [
  "id", "day", "received_at", "survey_version", "design", "src", "device", "duration_sec",
  "sell_pct", "buy_pct", "city", "age", "owned_count", "brand", "paid", "bought_when",
  "box_papers", "sold_before", "sell_offer", "sell_answer", "sell_min_pct", "trade_in",
  "sell_mode", "bought_used_before", "budget", "brands_wanted", "buy_test", "barriers",
  "convince", "channel", "interest", "consent", "country", "is_demo",
] as const;

/** The leads file (pii=1) adds these. */
export const LEADS_EXTRA_COLUMNS = ["contact_name", "contact_email", "whatsapp", "consent_at"] as const;

/** One CSV cell: arrays of strings joined with "; ", objects as JSON, formula guard, quoting. */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = Array.isArray(v)
    ? v.every((x) => typeof x === "string")
      ? v.join("; ")
      : JSON.stringify(v)
    : typeof v === "object"
      ? JSON.stringify(v)
      : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const BOM = String.fromCharCode(0xfeff); // UTF-8 BOM so Excel reads the file as UTF-8

/** Full CSV text (BOM + header + rows, CRLF line endings). */
export function buildCsv(columns: readonly string[], rows: readonly Record<string, unknown>[]): string {
  const lines = [columns.map(csvCell).join(",")];
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c])).join(","));
  return BOM + lines.join("\r\n") + "\r\n";
}

/** Export rows → CSV. pii=true: opted-in rows with at least one contact detail, plus the leads columns. */
export function buildExportCsv(rows: readonly Record<string, unknown>[], pii: boolean): string {
  const cols: string[] = pii ? [...EXPORT_COLUMNS, ...LEADS_EXTRA_COLUMNS] : [...EXPORT_COLUMNS];
  const kept = pii
    ? rows.filter((r) => isLead(r as unknown as Parameters<typeof isLead>[0]))
    : rows;
  return buildCsv(cols, kept);
}

export function exportFilename(pii: boolean, istDate: string): string {
  return `${pii ? "survey-leads" : "survey-responses"}-${istDate}.csv`;
}
