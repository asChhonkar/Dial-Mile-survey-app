import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { responseSchema } from "@/lib/schema";
import { loadWatchSurvey, optionValue, type SurveyQuestion, type WatchSurveyApi } from "@/lib/survey-def";
import { maskEmail, maskName } from "@/lib/analytics/mask";
import { isLead, toListRow } from "@/lib/analytics/aggregate";
import { buildDetail } from "@/lib/analytics/detail";
import { buildExportCsv, EXPORT_COLUMNS, LEADS_EXTRA_COLUMNS } from "@/lib/analytics/csv";
import { deepScrub, isBlockedKey } from "@/lib/ai/snapshot";
import { generateSeed } from "@/scripts/seed-lib";
import { buyAnswers } from "../helpers/survey-answers";
import { row } from "../fixtures/analytics-fixture";

// The last step: the consent box is compulsory; name, email and WhatsApp number are
// all optional (founder's ruling, 15 Dec 2026, replacing "number is required").
// The three contact fields are treated as personal data everywhere on the dashboard.

function question(api: WatchSurveyApi, id: string): SurveyQuestion {
  for (const s of api.steps) for (const q of s.questions) if (q.id === id) return q;
  throw new Error(`question ${id} not found`);
}
const first = (api: WatchSurveyApi, id: string) => optionValue(question(api, id).options![0]);

/** A non-owner's answers (shortest valid path), plus whatever contact answers are given. */
function payloadWith(contact: Record<string, unknown>) {
  const api = loadWatchSurvey({ search: "?src=test" });
  const s = api.createSession("C");
  s.answers = {
    city: first(api, "city"),
    age: first(api, "age"),
    owned_count: "None",
    bought_used_before: first(api, "bought_used_before"),
    budget: first(api, "budget"),
    buy_test: buyAnswers(api, first(api, "budget")),
    barriers: [first(api, "barriers")],
    convince: [first(api, "convince")],
    channel: first(api, "channel"),
    ...contact,
  };
  api.pruneHidden(s);
  s.lastStep = "done";
  return api.buildPayload(s, true);
}

describe("the form's last step", () => {
  const api = loadWatchSurvey();
  const step = api.steps[api.steps.length - 1];

  it("is still the 'contact' step and now asks name, email, then the number", () => {
    expect(step.id).toBe("contact");
    expect(step.questions.map((q) => q.id)).toEqual(["interest", "contact_name", "contact_email", "whatsapp"]);
    // "required" on the phone question means its consent box, not the number.
    expect(step.questions.filter((q) => q.required).map((q) => q.id)).toEqual(["whatsapp"]);
    expect(question(api, "contact_email")).toMatchObject({ type: "text", format: "email", inputType: "email", autocomplete: "email" });
    expect(question(api, "contact_name")).toMatchObject({ type: "text", autocomplete: "name" });
  });

  it("checks the email format only when something was typed", () => {
    const q = question(api, "contact_email");
    expect(api.validate(q, undefined)).toBeNull();
    expect(api.validate(q, "   ")).toBeNull();
    expect(api.validate(q, "asha@example.com")).toBeNull();
    for (const bad of ["asha", "asha@", "asha@example", "a b@example.com", "@example.com"]) {
      expect(api.validate(q, bad), bad).toMatch(/valid email/i);
    }
  });

  it("needs only the consent box: the number is optional for everyone", () => {
    const q = question(api, "whatsapp");
    for (const answers of [{}, { contact_name: "Asha" }, { city: "Delhi" }, { city: "Outside India" }]) {
      for (const v of [undefined, { number: "", consent: false }, { number: "9876543210", consent: false }]) {
        expect(api.validate(q, v, answers)).toMatch(/consent/i);
      }
      expect(api.validate(q, { number: "", consent: true }, answers)).toBeNull();
      expect(api.validate(q, { number: "9876543210", consent: true }, answers)).toBeNull();
    }
  });

  it("checks the number's format only when one was typed", () => {
    const q = question(api, "whatsapp");
    expect(api.validate(q, { number: "12345", consent: true }, {})).toMatch(/10-digit/);
    expect(api.validate(q, { number: "5876543210", consent: true }, {})).toMatch(/10-digit/);
  });

  it("the consent text names the brand and both uses", () => {
    expect(question(api, "whatsapp").consentLabel).toMatch(/Dial&Mile/);
    expect(question(api, "whatsapp").consentLabel).toMatch(/research/);
    expect(question(api, "whatsapp").consentLabel).toMatch(/opt out/);
  });
});

describe("buildPayload + responseSchema", () => {
  it("sends name, email and number when consent is ticked", () => {
    const p = payloadWith({
      contact_name: "  Asha   Verma ",
      contact_email: " Asha.Verma@Example.COM ",
      whatsapp: { number: "9876543210", consent: true },
    });
    expect(p).toMatchObject({ contact_name: "Asha Verma", contact_email: "asha.verma@example.com", whatsapp: "9876543210", consent: true });
    expect(p.consent_at).not.toBeNull();
    const r = responseSchema.safeParse(p);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ contact_name: "Asha Verma", contact_email: "asha.verma@example.com" });
  });

  it("an email alone (no number) is a lead, with consent", () => {
    const p = payloadWith({ contact_email: "asha@example.com", whatsapp: { number: "", consent: true } });
    expect(p).toMatchObject({ contact_name: null, contact_email: "asha@example.com", whatsapp: null, consent: true });
    expect(responseSchema.safeParse(p).success).toBe(true);
  });

  it("sends no contact details at all without consent", () => {
    const p = payloadWith({ contact_name: "Asha", contact_email: "asha@example.com", whatsapp: { number: "9876543210", consent: false } });
    expect(p).toMatchObject({ contact_name: null, contact_email: null, whatsapp: null, consent: false, consent_at: null });
    expect(responseSchema.safeParse(p).success).toBe(false); // and the server refuses the response
  });

  it("consent ticked but nothing typed: consent is recorded, and it is not a lead", () => {
    const p = payloadWith({ whatsapp: { number: "", consent: true } });
    expect(p).toMatchObject({ contact_name: null, contact_email: null, whatsapp: null, consent: true });
    expect(typeof p.consent_at).toBe("string");
    expect(responseSchema.safeParse(p).success).toBe(true);
    expect(isLead(row({ consent: true, consent_at: "2026-12-15T00:00:00Z" }))).toBe(false);
    expect(isLead(row({ consent: true, consent_at: "2026-12-15T00:00:00Z", contact_email: "a@b.in" }))).toBe(true);
  });

  const base = () => payloadWith({ whatsapp: { number: "", consent: true } });

  it("server: a payload without the two keys (older cached form) is accepted as null", () => {
    const p = { ...base() };
    delete p.contact_name;
    delete p.contact_email;
    const r = responseSchema.safeParse(p);
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ contact_name: null, contact_email: null });
  });

  it("server: blank strings become null, email is lower-cased", () => {
    const r = responseSchema.safeParse({ ...base(), contact_name: "  ", contact_email: "A@B.IN", consent: true, consent_at: new Date().toISOString() });
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ contact_name: null, contact_email: "a@b.in" });
  });

  it("server: any response without consent is refused, with or without contact details", () => {
    for (const extra of [{}, { contact_name: "Asha" }, { contact_email: "asha@example.com" }]) {
      const r = responseSchema.safeParse({ ...base(), ...extra, consent: false, consent_at: null });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues.some((i) => i.path[0] === "consent")).toBe(true);
    }
  });

  it("server: bad emails and over-long values are refused", () => {
    const ok = { consent: true, consent_at: new Date().toISOString() };
    for (const contact_email of ["asha", "asha@example", "a b@example.com", `${"x".repeat(250)}@example.com`]) {
      expect(responseSchema.safeParse({ ...base(), ...ok, contact_email }).success, contact_email).toBe(false);
    }
    expect(responseSchema.safeParse({ ...base(), ...ok, contact_name: "x".repeat(81) }).success).toBe(false);
    expect(responseSchema.safeParse({ ...base(), ...ok, contact_name: 42 }).success).toBe(false);
  });
});

describe("masking", () => {
  it("maskName keeps only the first letter of each word", () => {
    expect(maskName("Asha Verma")).toBe("A••• V••••");
    expect(maskName("  Asha  ")).toBe("A•••");
    expect(maskName("A")).toBe("A•");
    expect(maskName("Bartholomew")).toBe("B••••••"); // never more than 6 dots
    expect(maskName(null)).toBeNull();
    expect(maskName("   ")).toBeNull();
  });

  it("maskEmail keeps the first letters and the ending", () => {
    expect(maskEmail("asha.verma@example.com")).toBe("a••••••@e••••••.com");
    expect(maskEmail("a@b.in")).toBe("a•@b•.in");
    expect(maskEmail("not-an-email")).toBe("n••••••");
    expect(maskEmail(null)).toBeNull();
    expect(maskEmail("")).toBeNull();
  });

  it("masked values never contain the rest of the name or address", () => {
    expect(maskName("Asha Verma")).not.toMatch(/sha|erma/);
    expect(maskEmail("asha.verma@example.com")).not.toMatch(/sha|verma|xample/);
  });
});

describe("dashboard rows", () => {
  const lead = row({
    id: "00000000-0000-4000-8000-0000000009c1",
    contact_name: "Asha Verma",
    contact_email: "asha.verma@example.com",
    whatsapp: "9876543212",
    consent: true,
    consent_at: "2026-12-10T10:00:00.000Z",
  });

  it("list rows carry masked values only", () => {
    const l = toListRow(lead, new Set());
    expect(l).toMatchObject({ nameMasked: "A••• V••••", emailMasked: "a••••••@e••••••.com", whatsappMasked: "98xxxxxx12" });
    const text = JSON.stringify(l);
    for (const secret of ["Asha", "Verma", "asha.verma", "9876543212"]) expect(text).not.toContain(secret);
    expect(toListRow(row(), new Set())).toMatchObject({ nameMasked: null, emailMasked: null, whatsappMasked: null });
  });

  it("detail is masked by default and real with reveal", () => {
    const api = loadWatchSurvey();
    const d = { ...lead, started_at: null, submitted_at: null };
    const masked = buildDetail(d, api, { dupIds: new Set(), reveal: false });
    expect(masked).toMatchObject({ contactName: "A••• V••••", contactEmail: "a••••••@e••••••.com", whatsapp: "98xxxxxx12", whatsappRevealed: false });
    const shown = buildDetail(d, api, { dupIds: new Set(), reveal: true });
    expect(shown).toMatchObject({ contactName: "Asha Verma", contactEmail: "asha.verma@example.com", whatsapp: "9876543212", whatsappRevealed: true });
    // contact fields are shown in their own block, never in the answers list
    for (const id of ["contact_name", "contact_email", "whatsapp"]) expect(masked.answers.map((a) => a.questionId)).not.toContain(id);
  });
});

describe("CSV exports", () => {
  const rows = [
    { id: "1", consent: true, contact_name: "Asha Verma", contact_email: "asha@example.com", whatsapp: "9876543210", consent_at: "2026-12-10T00:00:00Z" },
    { id: "2", consent: true, contact_name: null, contact_email: "only-email@example.com", whatsapp: null, consent_at: "2026-12-10T00:00:00Z" },
    { id: "3", consent: false, contact_name: null, contact_email: null, whatsapp: null, consent_at: null },
  ];

  it("the default file has no name, email or number", () => {
    for (const c of ["contact_name", "contact_email", "whatsapp"]) expect(EXPORT_COLUMNS).not.toContain(c);
    const csv = buildExportCsv(rows, false);
    expect(csv).not.toContain("Asha");
    expect(csv).not.toContain("example.com");
  });

  it("the leads file adds them, and keeps a lead who left only an email", () => {
    expect([...LEADS_EXTRA_COLUMNS]).toEqual(["contact_name", "contact_email", "whatsapp", "consent_at"]);
    const lines = buildExportCsv(rows, true).trim().split("\r\n");
    expect(lines).toHaveLength(3); // header + 2 leads
    expect(lines[1]).toContain("Asha Verma,asha@example.com,9876543210");
    expect(lines[2]).toContain("only-email@example.com");
  });
});

describe("AI summary snapshot", () => {
  it("drops contact keys and redacts email addresses in text", () => {
    expect(isBlockedKey("contact_name")).toBe(true);
    expect(isBlockedKey("contactName")).toBe(true);
    expect(isBlockedKey("contact_email")).toBe(true);
    const out = JSON.stringify(deepScrub({ contact_name: "Asha Verma", contactEmail: "asha@example.com", note: "write to asha@example.com" }));
    expect(out).not.toContain("Asha");
    expect(out).not.toContain("asha@example.com");
  });
});

describe("demo data", () => {
  const data = generateSeed({ now: new Date() });
  const leads = data.responses.filter((r) => r.whatsapp);

  it("demo leads get obviously fake contact details tied to their fake number", () => {
    expect(leads.length).toBeGreaterThan(50);
    for (const r of leads) {
      const tag = String(r.whatsapp).slice(-5);
      expect(r.contact_name).toBe(`Demo Lead ${tag}`);
      expect(r.contact_email).toBe(Number(tag) % 3 === 0 ? null : `demo.lead${tag}@example.com`);
    }
    expect(leads.some((r) => r.contact_email === null)).toBe(true);
    expect(leads.some((r) => r.contact_email !== null)).toBe(true);
  });

  it("everyone consented; people who left no number have no other details", () => {
    expect(data.responses.every((r) => r.consent && typeof r.consent_at === "string")).toBe(true);
    for (const r of data.responses.filter((x) => !x.whatsapp)) {
      expect(r.contact_name ?? null).toBeNull();
      expect(r.contact_email ?? null).toBeNull();
    }
  });

  it("the migration backfills existing demo rows with the same rule, and only demo rows", () => {
    const sql = readFileSync(join(process.cwd(), "supabase", "migrations", "20261213120000_contact_details.sql"), "utf8");
    expect(sql).toContain("'Demo Lead ' || right(whatsapp, 5)");
    expect(sql).toContain("'demo.lead' || right(whatsapp, 5) || '@example.com'");
    expect(sql).toMatch(/where is_demo\s+and consent/);
  });
});
