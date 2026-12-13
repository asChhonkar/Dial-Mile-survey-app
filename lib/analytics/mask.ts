/**
 * WhatsApp number masking for the dashboard: keep the first 2 and last 2
 * digits, e.g. "9876543212" → "98xxxxxx12". A leading +91 / 91 country code
 * (12 digits) is dropped first. Inputs with 4 or fewer digits are fully masked
 * so nothing short leaks. Null / empty / no digits → null.
 */
export function maskPhone(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  let d = String(raw).replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length <= 4) return "x".repeat(d.length);
  return d.slice(0, 2) + "x".repeat(d.length - 4) + d.slice(-2);
}
