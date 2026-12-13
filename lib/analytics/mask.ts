/**
 * Masking of personal contact details for the dashboard.
 *
 * WhatsApp number: keep the first 2 and last 2
 * digits, e.g. "9876543212" → "98xxxxxx12". A leading +91 / 91 country code
 * (12 digits) is dropped first. Inputs with 4 or fewer digits are fully masked
 * so nothing short leaks. Null / empty / no digits → null.
 */
const DOT = "\u2022";

/** First character kept, the rest as dots (never more than 6, so length is not given away). */
function maskWord(word: string): string {
  const chars = Array.from(word);
  if (chars.length === 0) return "";
  return chars[0] + DOT.repeat(Math.min(Math.max(chars.length - 1, 1), 6));
}

/** "Rahul Sharma" → "R•••• S•••••". Null / blank → null. */
export function maskName(raw: string | null | undefined): string | null {
  const words = String(raw ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return words.slice(0, 4).map(maskWord).join(" ");
}

/** "rahul.sharma@gmail.com" → "r••••••@g••••.com" (the ending is kept). Null / blank → null. */
export function maskEmail(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const at = s.lastIndexOf("@");
  if (at <= 0) return maskWord(s);
  const domain = s.slice(at + 1);
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const ending = dot > 0 ? domain.slice(dot) : "";
  return `${maskWord(s.slice(0, at))}@${maskWord(host)}${ending}`;
}

export function maskPhone(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  let d = String(raw).replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length <= 4) return "x".repeat(d.length);
  return d.slice(0, 2) + "x".repeat(d.length - 4) + d.slice(-2);
}
