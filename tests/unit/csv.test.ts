import { describe, expect, it } from "vitest";
import { BOM, buildCsv, buildExportCsv, csvCell, EXPORT_COLUMNS, exportFilename } from "@/lib/analytics/csv";

describe("csvCell", () => {
  it("empty for null / undefined", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
  it("plain values pass through", () => {
    expect(csvCell("Delhi")).toBe("Delhi");
    expect(csvCell(42)).toBe("42");
    expect(csvCell(true)).toBe("true");
  });
  it("quotes commas, quotes and newlines (doubling inner quotes)", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(csvCell("cr\rhere")).toBe('"cr\rhere"');
  });
  it("blocks formula injection for = + - @ tab CR", () => {
    expect(csvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvCell("+91 98")).toBe("'+91 98");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("\tx")).toBe("'\tx");
    expect(csvCell("\rx")).toBe("\"'\rx\"");
    expect(csvCell('=HYPERLINK("x","y")')).toBe('"\'=HYPERLINK(""x"",""y"")"');
    expect(csvCell("a=b")).toBe("a=b");
  });
  it("string arrays join with '; ', other arrays / objects as JSON", () => {
    expect(csvCell(["Tissot", "Seiko"])).toBe("Tissot; Seiko");
    expect(csvCell([{ watch_id: "prx", answer: "yes" }])).toBe('"[{""watch_id"":""prx"",""answer"":""yes""}]"');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
    expect(csvCell([])).toBe("");
  });
});

describe("buildCsv / buildExportCsv", () => {
  const rows = [
    { id: "1", city: "Delhi", consent: true, whatsapp: "9876543210", consent_at: "2026-12-10T00:00:00Z" },
    { id: "2", city: "Noida, UP", consent: false, whatsapp: null, consent_at: null },
  ];
  it("starts with a BOM, CRLF lines", () => {
    const csv = buildCsv(["id", "city"], rows);
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect([...Buffer.from(csv, "utf8").subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.slice(1).split("\r\n")).toEqual(["id,city", "1,Delhi", '2,"Noida, UP"', ""]);
  });
  it("default export has no whatsapp / consent_at / ip_hash / user_agent columns", () => {
    const header = buildExportCsv(rows, false).slice(1).split("\r\n")[0].split(",");
    expect(header).toEqual([...EXPORT_COLUMNS]);
    for (const c of ["whatsapp", "consent_at", "ip_hash", "user_agent"]) expect(header).not.toContain(c);
    expect(buildExportCsv(rows, false)).not.toContain("9876543210");
    expect(buildExportCsv(rows, false).slice(1).split("\r\n").filter(Boolean)).toHaveLength(3);
  });
  it("leads export: opted-in rows only, with whatsapp + consent_at", () => {
    const lines = buildExportCsv(rows, true).slice(1).split("\r\n").filter(Boolean);
    const header = lines[0].split(",");
    expect(header.slice(-2)).toEqual(["whatsapp", "consent_at"]);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("9876543210");
    expect(lines[1].startsWith("1,")).toBe(true);
  });
  it("file names", () => {
    expect(exportFilename(false, "2026-12-13")).toBe("survey-responses-2026-12-13.csv");
    expect(exportFilename(true, "2026-12-13")).toBe("survey-leads-2026-12-13.csv");
  });
});
