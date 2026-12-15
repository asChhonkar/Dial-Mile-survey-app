import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import type { DashboardSummary, Distribution } from "@/lib/analytics/types";
import { DEFAULT_MODEL, getAiConfig } from "@/lib/ai/config";
import { buildSnapshot, REDACTED } from "@/lib/ai/snapshot";
import { buildMockSummary, MOCK_HEADLINE_PREFIX } from "@/lib/ai/mock";
import {
  AI_SUMMARY_JSON_SCHEMA,
  aiSummaryOutputSchema,
  buildUserMessage,
  PRICE_CAVEAT,
  SYSTEM_PROMPT,
} from "@/lib/ai/prompt";
import {
  AiOutputError,
  buildRequest,
  callClaude,
  describeError,
  generateSummary,
  parseResponse,
  type AnthropicLike,
  type BetaCreateParams,
  type BetaMessage,
} from "@/lib/ai/summary";

// Unit tests for the AI summary (LOCAL-BUILD-PLAN.md §9). No network: the
// Anthropic client is always a fake, and no test here touches the database.

// ---------------- env helpers ----------------
const ENV_KEYS = ["ANTHROPIC_API_KEY", "ANTHROPIC_USE_CLI_LOGIN", "AI_SUMMARY_MOCK", "ANTHROPIC_MODEL"] as const;
let saved: Record<string, string | undefined> = {};
beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

// ---------------- fixture ----------------
function dist(base: number, rows: [string, string, number][]): Distribution {
  return { base, rows: rows.map(([key, label, n]) => ({ key, label, n, pct: base ? n / base : null })) };
}
const empty: Distribution = { base: 0, rows: [] };

function fixture(): DashboardSummary {
  return {
    generatedAt: "2026-12-13T10:00:00.000Z",
    today: "2026-12-13",
    filters: { demo: "include" },
    demoCount: 0,
    demoInSlice: 0,
    lastResponseAt: "2026-12-13T09:55:00.000Z",
    kpis: {
      completed: 120,
      started: 200,
      completionRate: 0.6,
      medianDurationSec: 190,
      owners: 80,
      ownersPct: 80 / 120,
      sellOffered: 70,
      sellAccepted: 28,
      sellAcceptRate: 0.4,
      consented: 120,
      optins: 35,
    },
    goal: {
      target: 1000,
      paceLow: 800,
      paceHigh: 1000,
      windowDays: 30,
      completed: 120,
      firstDay: "2026-12-07",
      daysElapsed: 7,
      expectedByTodayLow: 187,
      expectedByTodayHigh: 233,
      projectedAt30: (120 / 7) * 30,
    },
    perDay: [{ day: "2026-12-13", completed: 20, started: 30 }],
    signalCheck: { completed: 120, withoutProgress: 6, share: 0.05 },
    funnel: [{ step: "intro", label: "Intro", order: 1, sessions: 200, ownersOnly: false, pctOfStart: 1 }],
    sellArms: [
      { arm: 85, n: 22, yes: 3, trade: 1, either: 1, low: 12, never: 5, accepted: 5, rate: 5 / 22, ciLow: 0.1, ciHigh: 0.43 },
      { arm: 115, n: 48, yes: 13, trade: 6, either: 4, low: 20, never: 5, accepted: 23, rate: 23 / 48, ciLow: 0.34, ciHigh: 0.62 },
    ],
    sellArmsTooFew: true,
    sellArmsEarlier: 0,
    sellMinPct: empty,
    buyTest: [],
    budget: dist(120, [
      ["u25k", "Under ₹25,000", 30],
      ["25-50k", "₹25,000–50,000", 55],
      ["50k+", "Above ₹50,000", 35],
    ]),
    brandsOwned: empty,
    brandsWanted: empty,
    paid: empty,
    boxPapers: empty,
    soldBefore: empty,
    boughtUsedBefore: empty,
    sellAnswer: empty,
    sellMode: empty,
    barriers: dist(120, [
      ["fakes", "Fear of fakes", 66],
      ["warranty", "No warranty", 40],
    ]),
    convince: dist(120, [["auth", "Authentication certificate", 70]]),
    channelPref: empty,
    interest: empty,
    srcChannel: empty,
    device: dist(120, [["mobile", "Mobile", 100], ["desktop", "Desktop", 20]]),
    city: empty,
    age: empty,
    quality: { speeders: 3, dupIp: 0, flagged: 3 },
    options: { srcs: ["ig", "wa"], designs: ["A", "C"] },
    priceNote: "Offers and pre-owned prices are test amounts",
  };
}

// ---------------- config ----------------
describe("config: enabled rule and precedence", () => {
  it("is off with no key, no CLI login and no mock", () => {
    expect(getAiConfig()).toEqual({ mode: "off", enabled: false, model: DEFAULT_MODEL });
  });
  it("treats a whitespace-only key as missing", () => {
    process.env.ANTHROPIC_API_KEY = "   ";
    expect(getAiConfig().mode).toBe("off");
  });
  it("is live with a non-empty ANTHROPIC_API_KEY", () => {
    process.env.ANTHROPIC_API_KEY = "placeholder-not-a-key";
    expect(getAiConfig()).toMatchObject({ mode: "live", enabled: true });
  });
  it("is live with ANTHROPIC_USE_CLI_LOGIN=1 and no key", () => {
    process.env.ANTHROPIC_USE_CLI_LOGIN = "1";
    expect(getAiConfig().mode).toBe("live");
    process.env.ANTHROPIC_USE_CLI_LOGIN = "0";
    expect(getAiConfig().mode).toBe("off");
  });
  it("mock wins over a key and over CLI login", () => {
    process.env.ANTHROPIC_API_KEY = "placeholder-not-a-key";
    process.env.ANTHROPIC_USE_CLI_LOGIN = "1";
    process.env.AI_SUMMARY_MOCK = "1";
    expect(getAiConfig()).toMatchObject({ mode: "mock", enabled: true });
  });
  it("reads ANTHROPIC_MODEL at call time, defaulting to claude-opus-5-5", () => {
    expect(getAiConfig().model).toBe("claude-opus-5-5");
    process.env.ANTHROPIC_MODEL = "claude-sonnet-5-5";
    expect(getAiConfig().model).toBe("claude-sonnet-5-5");
  });
});

// ---------------- snapshot ----------------
describe("snapshot: aggregates only, nothing personal", () => {
  it("drops filter options and keeps the aggregates", () => {
    const snap = buildSnapshot(fixture());
    expect("options" in snap).toBe(false);
    expect(snap.kpis.completed).toBe(120);
    expect(snap.sellArms).toHaveLength(2);
    expect(snap.budget.rows[1].label).toBe("₹25,000–50,000");
  });

  it("strips personal keys and personal-looking values even if they sneak in", () => {
    const dirty = fixture() as unknown as Record<string, unknown>;
    dirty.whatsapp = "9876543210";
    dirty.ip_hash = "abc123hash";
    dirty.user_agent = "Mozilla/5.0";
    dirty.userAgent = "Mozilla/5.0";
    dirty.responseIds = ["0b1c2d3e-1111-4222-8333-444455556666"];
    dirty.free_text = "my number is 9876543210";
    dirty.rows = [{ id: "0b1c2d3e-1111-4222-8333-444455556666", whatsapp: "+91 9123456789", city: "Delhi", ipHash: "x" }];
    (dirty.kpis as Record<string, unknown>).whatsappNumbers = ["9000000001"];
    (dirty.budget as Distribution).rows[0].label = "call 9876543210 or a@b.com from 10.1.2.3 (0b1c2d3e-1111-4222-8333-444455556666)";

    const snap = buildSnapshot(dirty as unknown as DashboardSummary);
    const json = JSON.stringify(snap);

    for (const banned of [
      "9876543210",
      "9123456789",
      "9000000001",
      "abc123hash",
      "Mozilla",
      "0b1c2d3e-1111-4222-8333-444455556666",
      "a@b.com",
      "10.1.2.3",
    ]) {
      expect(json).not.toContain(banned);
    }
    for (const key of ["whatsapp", "ip_hash", "ipHash", "user_agent", "userAgent", "responseIds", "free_text", '"id"']) {
      expect(json).not.toContain(key);
    }
    expect(snap.budget.rows[0].label).toContain(REDACTED);
    // non-personal content of the injected row survives
    expect(json).toContain("Delhi");
  });

  it("the user message embeds the scrubbed snapshot only", () => {
    const msg = buildUserMessage(buildSnapshot(fixture()));
    expect(msg).toContain('"completed":120');
    expect(msg).not.toContain('"options"');
  });
});

// ---------------- mock ----------------
describe("mock summary is built from the real numbers", () => {
  it("labels itself, cites the numbers and warns about small arms and placeholders", () => {
    const out = buildMockSummary(buildSnapshot(fixture()));
    expect(aiSummaryOutputSchema.safeParse(out).success).toBe(true);
    expect(out.headline.startsWith(MOCK_HEADLINE_PREFIX)).toBe(true);
    expect(out.headline).toContain("120 completed");
    const evidence = out.findings.flatMap((f) => f.evidence).join("\n");
    expect(evidence).toContain("Completed: 120");
    expect(evidence).toContain("85% offer: 5 of 22");
    expect(evidence).toContain("115% offer: 23 of 48");
    expect(evidence).toContain("₹25,000–50,000");
    expect(evidence).toContain("Fear of fakes");
    expect(out.findings.find((f) => f.title.includes("sell"))?.confidence).toBe("low"); // sellArmsTooFew
    expect(out.caveats.some((c) => c.includes("85% sell offer") && c.includes("n=22"))).toBe(true);
    expect(out.caveats.some((c) => c.includes("115% sell offer"))).toBe(false); // n=48 >= 30
    expect(out.caveats).toContain(PRICE_CAVEAT);
  });

  it("handles zero completed responses", () => {
    const s = fixture();
    s.kpis = { ...s.kpis, completed: 0, started: 0, sellOffered: 0, sellAccepted: 0, completionRate: null, sellAcceptRate: null };
    s.sellArms = [];
    const out = buildMockSummary(buildSnapshot(s));
    expect(out.headline).toContain("no completed responses");
    expect(out.findings).toHaveLength(0);
    expect(out.caveats).toContain(PRICE_CAVEAT);
  });

  it("warns about demo data when the slice contains demo rows", () => {
    const s = fixture();
    s.demoCount = 400;
    s.demoInSlice = 40;
    const out = buildMockSummary(buildSnapshot(s));
    expect(out.caveats.some((c) => c.includes("demo") && c.includes("40 of"))).toBe(true);
  });

  it("does not warn about demo data when the slice has none, even if the database does", () => {
    const s = fixture();
    s.demoCount = 400;
    s.demoInSlice = 0;
    const out = buildMockSummary(buildSnapshot(s));
    expect(out.caveats.some((c) => c.includes("demo"))).toBe(false);
  });
});

// ---------------- prompt + schema ----------------
describe("prompt and schema", () => {
  it("system prompt carries the §9 rules", () => {
    expect(SYSTEM_PROMPT).toContain("pre-owned");
    expect(SYSTEM_PROMPT).toContain("India");
    expect(SYSTEM_PROMPT).toMatch(/Use only the numbers/);
    expect(SYSTEM_PROMPT).toMatch(/Never invent/);
    expect(SYSTEM_PROMPT).toMatch(/Cite your numbers/);
    expect(SYSTEM_PROMPT).toContain("fewer than 30");
    expect(SYSTEM_PROMPT).toContain(PRICE_CAVEAT);
    expect(SYSTEM_PROMPT).toMatch(/plain English/);
    expect(SYSTEM_PROMPT).toMatch(/not a statistician/);
  });

  it("schema is structured-outputs compatible", () => {
    const objects: Record<string, unknown>[] = [];
    const walk = (n: unknown) => {
      if (n && typeof n === "object") {
        const o = n as Record<string, unknown>;
        if (o.type === "object") objects.push(o);
        Object.values(o).forEach(walk);
      }
    };
    walk(AI_SUMMARY_JSON_SCHEMA);
    expect(objects.length).toBe(2); // summary + finding
    for (const o of objects) {
      expect(o.additionalProperties).toBe(false);
      expect(Object.keys(o.properties as object).sort()).toEqual([...(o.required as string[])].sort());
    }
    const text = JSON.stringify(AI_SUMMARY_JSON_SCHEMA);
    for (const unsupported of ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"]) {
      expect(text).not.toContain(unsupported);
    }
    expect(AI_SUMMARY_JSON_SCHEMA.properties.findings.items.properties.confidence.enum).toEqual(["high", "medium", "low"]);
  });
});

// ---------------- live request shape (fake client) ----------------
const GOOD_OUTPUT = {
  headline: "40% of owners would sell at the offered price.",
  findings: [{ title: "Sell rate", explanation: "28 of 70 said yes.", evidence: ["Sell yes: 28 of 70 (40%)"], confidence: "medium" }],
  caveats: [PRICE_CAVEAT],
  next_actions: ["Collect more"],
  questions_to_investigate: ["Why?"],
};

function message(over: Partial<Record<string, unknown>> = {}): BetaMessage {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    content: [
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "text", text: JSON.stringify(GOOD_OUTPUT), citations: null },
    ],
    stop_reason: "end_turn",
    stop_sequence: null,
    stop_details: null,
    usage: { input_tokens: 5000, output_tokens: 900, cache_creation_input_tokens: null, cache_read_input_tokens: null },
    ...over,
  } as unknown as BetaMessage;
}

function fakeClient(impl: (p: BetaCreateParams) => Promise<BetaMessage>) {
  const create = vi.fn(impl);
  const client: AnthropicLike = { beta: { messages: { create } } };
  return { client, create };
}

describe("live request (fake client, no network)", () => {
  it("builds the request per the claude-api skill", async () => {
    const { client, create } = fakeClient(async () => message());
    const snap = buildSnapshot(fixture());
    const res = await callClaude(client, snap, "claude-opus-5-5");

    expect(create).toHaveBeenCalledTimes(1);
    const p = create.mock.calls[0][0];
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.fallbacks).toBe("default");
    expect(p.output_config?.effort).toBe("high");
    expect(p.output_config?.format).toEqual({ type: "json_schema", schema: AI_SUMMARY_JSON_SCHEMA });
    expect(p.max_tokens).toBe(16000);
    expect(p.system).toBe(SYSTEM_PROMPT);
    expect("thinking" in p).toBe(false);
    expect("stream" in p).toBe(false);
    expect(p.messages).toHaveLength(1);
    expect(p.messages[0].role).toBe("user");
    expect(String(p.messages[0].content)).toContain('"completed":120');

    expect(res.output).toEqual(GOOD_OUTPUT);
    expect(res.inputTokens).toBe(5000);
    expect(res.outputTokens).toBe(900);
    expect(res.model).toBe("claude-opus-5-5");
  });

  it("uses the configured model id", () => {
    expect(buildRequest(buildSnapshot(fixture()), "claude-sonnet-5-5").model).toBe("claude-sonnet-5-5");
  });

  it("records the model that actually answered and counts cache tokens as input", () => {
    const r = parseResponse(
      message({
        model: "claude-opus-4-8",
        usage: { input_tokens: 100, output_tokens: 10, cache_creation_input_tokens: 20, cache_read_input_tokens: 5 },
      })
    );
    expect(r.model).toBe("claude-opus-4-8");
    expect(r.inputTokens).toBe(125);
  });

  it("refusal is an error, checked before content is read", () => {
    const m = message({
      stop_reason: "refusal",
      stop_details: { type: "refusal", category: "cyber", explanation: null },
      content: [],
    });
    expect(() => parseResponse(m)).toThrow(AiOutputError);
    expect(() => parseResponse(m)).toThrow(/declined/);
    expect(() => parseResponse(m)).toThrow(/cyber/);
  });

  it("max_tokens truncation is an error even if the text looks complete", () => {
    expect(() => parseResponse(message({ stop_reason: "max_tokens" }))).toThrow(/cut off/);
  });

  it("other stop reasons are errors", () => {
    expect(() => parseResponse(message({ stop_reason: "pause_turn" }))).toThrow(/pause_turn/);
  });

  it("invalid JSON and schema mismatches are readable errors", () => {
    const bad = message({ content: [{ type: "text", text: "not json", citations: null }] });
    expect(() => parseResponse(bad)).toThrow(/not valid JSON/);
    const wrong = message({ content: [{ type: "text", text: JSON.stringify({ headline: 1 }), citations: null }] });
    expect(() => parseResponse(wrong)).toThrow(/expected summary format/);
    const none = message({ content: [] });
    expect(() => parseResponse(none)).toThrow(/no summary text/);
  });
});

// ---------------- typed errors ----------------
describe("typed SDK errors become readable messages", () => {
  const h = new Headers();
  const body = (type: string) => ({ type: "error", error: { type, message: "x" } });
  it.each([
    [new Anthropic.RateLimitError(429, body("rate_limit_error"), "rate", h), /rate limit/i],
    [new Anthropic.AuthenticationError(401, body("authentication_error"), "auth", h), /rejected the credentials/],
    [new Anthropic.PermissionDeniedError(403, body("permission_error"), "perm", h), /403/],
    [new Anthropic.NotFoundError(404, body("not_found_error"), "nf", h), /ANTHROPIC_MODEL/],
    [new Anthropic.BadRequestError(400, body("invalid_request_error"), "bad", h), /400/],
    [new Anthropic.OverloadedError(529, body("overloaded_error"), "over", h), /overloaded/],
    [new Anthropic.InternalServerError(500, body("api_error"), "ise", h), /server error \(500\)/],
    [new Anthropic.APIConnectionTimeoutError(), /timed out/],
    [new Anthropic.APIConnectionError({ message: "ECONNRESET" }), /Could not reach the Claude API/],
    [new Anthropic.CredentialsError("none"), /No Claude credentials found/],
    [new AiOutputError("custom message"), /custom message/],
  ])("%s", (err, re) => {
    expect(describeError(err)).toMatch(re);
  });

  it("an SDK error thrown by the client surfaces through callClaude unchanged", async () => {
    const err = new Anthropic.RateLimitError(429, body("rate_limit_error"), "rate", h);
    const { client } = fakeClient(async () => {
      throw err;
    });
    await expect(callClaude(client, buildSnapshot(fixture()), "claude-opus-5-5")).rejects.toBe(err);
  });
});

// ---------------- generateSummary gate ----------------
describe("generateSummary", () => {
  it("returns not_configured in off mode without loading data or creating a client", async () => {
    const load = vi.fn();
    const createClient = vi.fn();
    const r = await generateSummary({ demo: "include" }, { load, createClient });
    expect(r).toEqual({ kind: "not_configured" });
    expect(load).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });
});
