import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { GET, POST } from "@/app/api/dashboard/ai-summary/route";
import { generateSummary, type AnthropicLike, type BetaCreateParams, type BetaMessage } from "@/lib/ai/summary";
import { PLACEHOLDER_CAVEAT } from "@/lib/ai/prompt";
import { supabaseAdmin } from "@/lib/supabase";
import type { AiSummaryListResponse, AiSummaryPostResponse, AiSummaryRecord } from "@/lib/analytics/types";

// Integration tests for /api/dashboard/ai-summary against the real local Supabase.
// The live Claude API is NEVER called: the route is only exercised in "off" and
// "mock" modes, and the live path runs through generateSummary with a fake client.
// Only ai_summaries rows created here are deleted (by id) in afterAll.

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  connection: async () => {},
}));

const ENV_KEYS = ["ANTHROPIC_API_KEY", "ANTHROPIC_USE_CLI_LOGIN", "AI_SUMMARY_MOCK", "ANTHROPIC_MODEL"] as const;
let saved: Record<string, string | undefined> = {};
const createdIds = new Set<string>();

function setEnv(env: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const k of ENV_KEYS) delete process.env[k];
  Object.assign(process.env, env);
}

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
});
afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});
afterAll(async () => {
  if (createdIds.size === 0) return;
  const { error } = await supabaseAdmin().from("ai_summaries").delete().in("id", [...createdIds]);
  if (error) throw new Error(error.message);
});

const BASE = "http://localhost:3000/api/dashboard/ai-summary";
const post = (qs = "demo=include") => POST(new Request(`${BASE}?${qs}`, { method: "POST" }));

async function json<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

async function dbRow(id: string) {
  const { data, error } = await supabaseAdmin().from("ai_summaries").select("*").eq("id", id).single();
  if (error) throw new Error(error.message);
  return data as Record<string, unknown>;
}

describe("not configured (no key, no CLI login, no mock)", () => {
  it("POST answers 409 ai_not_configured and stores nothing", async () => {
    setEnv({ ANTHROPIC_API_KEY: "", ANTHROPIC_USE_CLI_LOGIN: "0", AI_SUMMARY_MOCK: "0" });
    const res = await post();
    expect(res.status).toBe(409);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await json(res)).toEqual({ error: "ai_not_configured" });
  });

  it("GET reports enabled:false, mode:off", async () => {
    setEnv({ AI_SUMMARY_MOCK: "0" });
    const res = await GET(new Request(BASE));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json<AiSummaryListResponse>(res);
    expect(body.enabled).toBe(false);
    expect(body.mode).toBe("off");
    expect(body.model).toBe("claude-opus-5-5");
    expect(Array.isArray(body.summaries)).toBe(true);
  });
});

describe("mock mode (AI_SUMMARY_MOCK=1)", () => {
  it("POST 200 stores a status='mock' row built from the aggregates, and GET lists it first", async () => {
    setEnv({ AI_SUMMARY_MOCK: "1" });
    const res = await post("demo=include&design=C");
    expect(res.status).toBe(200);
    const { summary } = await json<AiSummaryPostResponse>(res);
    createdIds.add(summary.id);

    expect(summary.status).toBe("mock");
    expect(summary.model).toBe("mock");
    expect(summary.inputTokens).toBeNull();
    expect(summary.outputTokens).toBeNull();
    expect(summary.filters).toEqual({ demo: "include", design: "C" });
    expect(summary.output?.headline.startsWith("Mock summary")).toBe(true);
    expect(summary.output?.caveats).toContain(PLACEHOLDER_CAVEAT);

    const row = await dbRow(summary.id);
    expect(row.status).toBe("mock");
    const input = JSON.stringify(row.input);
    expect(input).toContain('"kpis"');
    expect(input).not.toContain('"options"');
    for (const banned of ["whatsapp", "ip_hash", "user_agent"]) expect(input).not.toContain(banned);

    const list = await json<AiSummaryListResponse>(await GET(new Request(BASE)));
    expect(list.enabled).toBe(true);
    expect(list.mode).toBe("mock");
    expect(list.summaries[0].id).toBe(summary.id);
  });

  it("concurrent POSTs: one is generated, the other gets 429 busy", async () => {
    setEnv({ AI_SUMMARY_MOCK: "1" });
    const [a, b] = await Promise.all([post(), post()]);
    const results = await Promise.all(
      [a, b].map(async (r) => ({ status: r.status, body: await json<{ summary?: AiSummaryRecord; error?: string }>(r) }))
    );
    for (const r of results) if (r.body.summary) createdIds.add(r.body.summary.id);
    expect(results.map((r) => r.status).sort()).toEqual([200, 429]);
    expect(results.find((r) => r.status === 429)?.body).toEqual({ error: "busy" });

    // the lock is released afterwards
    const again = await post();
    expect(again.status).toBe(200);
    createdIds.add((await json<AiSummaryPostResponse>(again)).summary.id);
  });
});

describe("live path with a fake client (no network)", () => {
  const OUTPUT = {
    headline: "Test headline.",
    findings: [{ title: "T", explanation: "E", evidence: ["Completed: 1"], confidence: "low" }],
    caveats: [PLACEHOLDER_CAVEAT],
    next_actions: ["A"],
    questions_to_investigate: ["Q"],
  };

  function fake(impl: (p: BetaCreateParams) => Promise<BetaMessage>) {
    const create = vi.fn(impl);
    const client: AnthropicLike = { beta: { messages: { create } } };
    return { client, create };
  }

  it("stores status='ok' with the served model and token usage", async () => {
    setEnv({ ANTHROPIC_USE_CLI_LOGIN: "1" }); // live mode without any key string
    const { client, create } = fake(
      async () =>
        ({
          id: "msg_fake",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-5",
          content: [{ type: "text", text: JSON.stringify(OUTPUT), citations: null }],
          stop_reason: "end_turn",
          stop_sequence: null,
          stop_details: null,
          usage: { input_tokens: 4321, output_tokens: 765, cache_creation_input_tokens: null, cache_read_input_tokens: null },
        }) as unknown as BetaMessage
    );
    const r = await generateSummary({ demo: "include" }, { createClient: () => client });
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    createdIds.add(r.summary.id);
    expect(r.summary).toMatchObject({ status: "ok", model: "claude-opus-5-5", inputTokens: 4321, outputTokens: 765, output: OUTPUT });

    const sent = JSON.stringify(create.mock.calls[0][0].messages);
    for (const banned of ["whatsapp", "ip_hash", "user_agent", '\\"options\\"']) expect(sent).not.toContain(banned);
    const row = await dbRow(r.summary.id);
    expect(row.input_tokens).toBe(4321);
    expect(row.output_tokens).toBe(765);
  });

  it("a typed SDK error stores status='error' with a readable message", async () => {
    setEnv({ ANTHROPIC_USE_CLI_LOGIN: "1" });
    const { client } = fake(async () => {
      throw new Anthropic.RateLimitError(429, { type: "error", error: { type: "rate_limit_error", message: "x" } }, "rate", new Headers());
    });
    const r = await generateSummary({ demo: "exclude" }, { createClient: () => client });
    expect(r.kind).toBe("error");
    if (r.kind !== "error") return;
    createdIds.add(r.summary.id);
    expect(r.error).toMatch(/rate limit/i);
    expect(r.summary).toMatchObject({ status: "error", model: "claude-opus-5-5", output: null, inputTokens: null });
    expect(r.summary.error).toBe(r.error);
    expect((await dbRow(r.summary.id)).status).toBe("error");
  });

  it("a refusal stores status='error'", async () => {
    setEnv({ ANTHROPIC_USE_CLI_LOGIN: "1" });
    const { client } = fake(
      async () =>
        ({
          id: "msg_fake",
          type: "message",
          role: "assistant",
          model: "claude-opus-5-5",
          content: [],
          stop_reason: "refusal",
          stop_details: { type: "refusal", category: null, explanation: null },
          stop_sequence: null,
          usage: { input_tokens: 10, output_tokens: 0, cache_creation_input_tokens: null, cache_read_input_tokens: null },
        }) as unknown as BetaMessage
    );
    const r = await generateSummary({ demo: "include" }, { createClient: () => client });
    expect(r.kind).toBe("error");
    if (r.kind !== "error") return;
    createdIds.add(r.summary.id);
    expect(r.error).toMatch(/declined/);
  });
});
