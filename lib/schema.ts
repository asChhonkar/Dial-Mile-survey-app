import { z } from "zod";

// Payload contract: SURVEY-SPEC.md §6 / WatchSurvey.buildPayload.
// Source: SURVEY-SETUP-GUIDE.md §3.6 (tested against a real buildPayload payload).
const text = (max: number) => z.string().trim().max(max);
const optText = (max: number) => text(max).nullable();
const textList = (maxItems: number) => z.array(text(80)).max(maxItems);
const rupees = z.int().min(0).max(100_000_000).nullable();
const src = z
  .string()
  .max(40)
  .transform((s) => s.replace(/[^\w-]/g, "").slice(0, 40) || "direct");
const design = z.enum(["A", "B", "C", "D", "E"]);
// Same rule as the form (survey-data.js): something@something.tld, no spaces.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Optional contact text. Missing, null or blank all become null: a copy of the
// form that a browser cached before these fields existed does not send them.
const contactName = z
  .string()
  .trim()
  .max(80)
  .nullish()
  .transform((v) => v || null);
const contactEmail = z
  .string()
  .trim()
  .max(254)
  .refine((v) => v === "" || EMAIL_RE.test(v), { message: "Not an email address" })
  .nullish()
  .transform((v) => (v ? v.toLowerCase() : null));

export const responseSchema = z
  .object({
    id: z.uuid(),
    survey_version: text(40),
    design,
    src,
    started_at: z.iso.datetime(),
    submitted_at: z.iso.datetime(),
    completed: z.boolean(),
    last_step: text(40),
    device: z.enum(["mobile", "tablet", "desktop"]),
    // % of new / of price paid until 2026-12-v3; % of the estimated fair price since v4.
    sell_pct: z.int().min(1).max(200),
    buy_pct: z.int().min(1).max(200),
    city: optText(80),
    age: optText(20),
    owned_count: optText(20),
    brand: optText(80),
    paid: rupees,
    bought_when: optText(60),
    box_papers: optText(30),
    sold_before: optText(10),
    sell_offer: rupees,
    // yes = sell, trade = trade in, either = both fine (trade / either since 2026-12-v3)
    sell_answer: z.enum(["yes", "trade", "either", "low", "never"]).nullable(),
    sell_min_pct: z.int().min(0).max(100).nullable(),
    trade_in: optText(30),
    sell_mode: optText(60),
    bought_used_before: optText(10),
    budget: optText(40),
    brands_wanted: textList(3),
    buy_test: z
      .array(
        z.object({
          watch_id: text(40),
          new_price: z.int().min(0).max(100_000_000),
          ref_price: z.int().min(0).max(100_000_000).nullish(), // since 2026-12-v4
          used_price: z.int().min(0).max(100_000_000),
          // definitely / probably since 2026-12-v4; yes until v3
          answer: z.enum(["definitely", "probably", "yes", "maybe", "no"]).nullable(),
        })
      )
      .max(10),
    barriers: textList(10),
    convince: textList(3),
    channel: optText(30),
    interest: optText(30),
    contact_name: contactName,
    contact_email: contactEmail,
    whatsapp: z.string().regex(/^[6-9]\d{9}$/).nullable(),
    consent: z.boolean(),
    consent_at: z.iso.datetime().nullable(),
    user_agent: z.string().max(300),
    hp: z.string().max(500),
  })
  // The consent box is compulsory for every response, with or without contact details.
  .refine((d) => d.consent && d.consent_at !== null, {
    message: "Consent is required",
    path: ["consent"],
  });

export const progressSchema = z.object({
  id: z.uuid(),
  design,
  src,
  step: z.string().regex(/^[a-z_]{1,24}$/),
  at: z.iso.datetime(),
});

export type SurveyResponse = z.infer<typeof responseSchema>;
export type ProgressEvent = z.infer<typeof progressSchema>;
