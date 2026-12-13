import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ZodError } from "zod";
import type {
  AiStatus,
  AiSummaryOutput,
  AiSummaryRecord,
  DashboardFilters,
  DashboardSummary,
} from "@/lib/analytics/types";
import { loadSummary } from "@/lib/analytics/server";
import { supabaseAdmin } from "@/lib/supabase";
import { getAiConfig, MOCK_MODEL_ID } from "./config";
import { buildMockSummary } from "./mock";
import { AI_SUMMARY_JSON_SCHEMA, aiSummaryOutputSchema, buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import { buildSnapshot, type AiSnapshot } from "./snapshot";

/**
 * AI summary generation (LOCAL-BUILD-PLAN.md §9). Server only.
 *
 * Request shape follows the claude-api skill (TypeScript):
 *  - client.beta.messages.create with betas ["server-side-fallback-2026-07-01"] and
 *    fallbacks: "default" (server-side refusal fallback, routed by refusal category);
 *  - output_config: { effort: "high", format: { type: "json_schema", schema } };
 *  - `thinking` omitted: on claude-opus-5-5 that runs adaptive thinking (the skill: omitting it
 *    is equivalent to {type:"adaptive"}), and it stays valid if ANTHROPIC_MODEL names another model;
 *  - non-streaming, max_tokens 16000 (the skill's non-streaming default);
 *  - stop_reason checked (refusal / max_tokens / anything but end_turn) before content is read.
 */

export type BetaMessage = Anthropic.Beta.Messages.BetaMessage;
export type BetaCreateParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

/** The slice of the SDK client we use. Tests pass a fake with the same shape. */
export interface AnthropicLike {
  beta: { messages: { create(params: BetaCreateParams): PromiseLike<BetaMessage> } };
}

export const SERVER_SIDE_FALLBACK_BETA = "server-side-fallback-2026-07-01";
export const AI_EFFORT = "high" as const;
export const AI_MAX_TOKENS = 16000;

/** Our own failure for problems found in a 200 response (refusal, truncation, bad JSON). */
export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiOutputError";
  }
}

export function buildRequest(snapshot: AiSnapshot, model: string): BetaCreateParams {
  return {
    model,
    max_tokens: AI_MAX_TOKENS,
    betas: [SERVER_SIDE_FALLBACK_BETA],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    output_config: {
      effort: AI_EFFORT,
      format: { type: "json_schema", schema: AI_SUMMARY_JSON_SCHEMA as unknown as Record<string, unknown> },
    },
    messages: [{ role: "user", content: buildUserMessage(snapshot) }],
  };
}

export interface ParsedAiResponse {
  output: AiSummaryOutput;
  model: string; // the model that actually served the reply (a fallback may have run)
  inputTokens: number;
  outputTokens: number;
}

/** Checks stop_reason, then parses and validates the JSON text. Throws AiOutputError. */
export function parseResponse(msg: BetaMessage): ParsedAiResponse {
  if (msg.stop_reason === "refusal") {
    const cat = msg.stop_details?.category;
    throw new AiOutputError(
      `Claude declined to summarise these numbers (refusal${cat ? `, category "${cat}"` : ""}), and the server-side fallback did not produce a summary either. Try again later or with different filters.`
    );
  }
  if (msg.stop_reason === "max_tokens") {
    throw new AiOutputError(
      `The summary was cut off because it reached the ${AI_MAX_TOKENS}-token output limit. Try again, or narrow the filters.`
    );
  }
  if (msg.stop_reason !== "end_turn") {
    throw new AiOutputError(`Claude stopped unexpectedly (stop_reason "${msg.stop_reason ?? "none"}"). Try again.`);
  }
  const text = msg.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (text.trim() === "") throw new AiOutputError("Claude returned no summary text. Try again.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AiOutputError("Claude's reply was not valid JSON. Try again.");
  }
  const parsed = aiSummaryOutputSchema.safeParse(json);
  if (!parsed.success) {
    throw new AiOutputError("Claude's reply did not match the expected summary format. Try again.");
  }
  const u = msg.usage;
  return {
    output: parsed.data,
    model: msg.model,
    // Total input = uncached + cache writes + cache reads (no caching is used today, so the extras are 0).
    inputTokens: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    outputTokens: u.output_tokens,
  };
}

/** Readable message for any failure, using the SDK's typed error classes (most specific first). */
export function describeError(e: unknown): string {
  if (e instanceof AiOutputError) return e.message;
  if (e instanceof Anthropic.CredentialsError) {
    return "No Claude credentials found. Add ANTHROPIC_API_KEY to survey-app/.env.local (or run `ant auth login` and set ANTHROPIC_USE_CLI_LOGIN=1), then restart the dev server.";
  }
  if (e instanceof Anthropic.AuthenticationError) {
    return "Claude rejected the credentials (401 authentication error). Check ANTHROPIC_API_KEY in survey-app/.env.local, or run `ant auth login` again, then restart.";
  }
  if (e instanceof Anthropic.PermissionDeniedError) {
    return "These Claude credentials are not allowed to use this model (403 permission error). Check the key's workspace and ANTHROPIC_MODEL.";
  }
  if (e instanceof Anthropic.RateLimitError) {
    return "Claude API rate limit reached (429), even after automatic retries. Wait a minute, then try again.";
  }
  if (e instanceof Anthropic.NotFoundError) {
    return "Claude could not find the model (404). Check ANTHROPIC_MODEL in survey-app/.env.local.";
  }
  if (e instanceof Anthropic.BadRequestError) {
    return `Claude rejected the request (400): ${e.apiMessage ?? e.message}`;
  }
  if (e instanceof Anthropic.APIConnectionTimeoutError) {
    return "The request to Claude timed out. Check your internet connection and try again.";
  }
  if (e instanceof Anthropic.APIConnectionError) {
    return "Could not reach the Claude API (connection error). Check your internet connection and try again.";
  }
  if (e instanceof Anthropic.OverloadedError) {
    return "Claude is overloaded right now (529). Try again in a few minutes.";
  }
  if (e instanceof Anthropic.InternalServerError) {
    return `The Claude API had a server error (${e.status}). Try again in a few minutes.`;
  }
  if (e instanceof Anthropic.APIError) {
    return `Claude API error${e.status ? ` ${e.status}` : ""}: ${e.apiMessage ?? e.message}`;
  }
  if (e instanceof ZodError) return "The summary data had an unexpected shape.";
  // Anything else (e.g. a database error) may carry internal details: log it
  // on the server and give the browser and ai_summaries a generic message.
  console.error("ai-summary: unexpected error:", e instanceof Error ? e.message : e);
  return "Could not load the survey data for the summary. Check that the local database is running (npm run db:start), then try again.";
}

/** One live call. Throws on any failure (typed SDK error or AiOutputError). */
export async function callClaude(client: AnthropicLike, snapshot: AiSnapshot, model: string): Promise<ParsedAiResponse> {
  const msg = await client.beta.messages.create(buildRequest(snapshot, model));
  return parseResponse(msg);
}

// ---------------- storage ----------------

interface AiSummaryRow {
  id: string;
  created_at: string;
  filters: unknown;
  model: string | null;
  status: AiStatus;
  error: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  output: unknown;
}

const SELECT_COLS = "id, created_at, filters, model, status, error, input_tokens, output_tokens, output";

function toFilters(v: unknown): DashboardFilters {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" && x !== "" ? x : undefined);
  const demo = o.demo === "exclude" || o.demo === "only" ? o.demo : "include";
  const f: DashboardFilters = { demo };
  if (str(o.from)) f.from = str(o.from);
  if (str(o.to)) f.to = str(o.to);
  if (str(o.src)) f.src = str(o.src);
  if (str(o.design)) f.design = str(o.design);
  return f;
}

export function toRecord(r: AiSummaryRow): AiSummaryRecord {
  const parsed = r.output == null ? null : aiSummaryOutputSchema.safeParse(r.output);
  return {
    id: r.id,
    createdAt: r.created_at,
    filters: toFilters(r.filters),
    model: r.model,
    status: r.status,
    error: r.error,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    output: parsed && parsed.success ? parsed.data : null,
  };
}

interface InsertRow {
  filters: DashboardFilters;
  model: string | null;
  input: AiSnapshot | null;
  output: AiSummaryOutput | null;
  input_tokens: number | null;
  output_tokens: number | null;
  status: AiStatus;
  error: string | null;
}

async function insertSummary(row: InsertRow): Promise<AiSummaryRecord> {
  const { data, error } = await supabaseAdmin().from("ai_summaries").insert(row).select(SELECT_COLS).single();
  if (error) throw new Error(`Could not store the AI summary: ${error.message}`);
  return toRecord(data as AiSummaryRow);
}

export async function listSummaries(limit = 50): Promise<AiSummaryRecord[]> {
  const n = Math.max(1, Math.min(200, Math.floor(limit)));
  const { data, error } = await supabaseAdmin()
    .from("ai_summaries")
    .select(SELECT_COLS)
    .order("created_at", { ascending: false })
    .limit(n);
  if (error) throw new Error(`Could not load AI summaries: ${error.message}`);
  return (data as AiSummaryRow[]).map(toRecord);
}

// ---------------- generation ----------------

export type GenerateResult =
  | { kind: "ok"; summary: AiSummaryRecord } // status ok or mock -> 200
  | { kind: "not_configured" } // -> 409 {error:"ai_not_configured"}
  | { kind: "busy" } // -> 429 {error:"busy"}
  | { kind: "error"; error: string; summary: AiSummaryRecord }; // stored with status error -> 502

export interface GenerateDeps {
  /** Factory for the Anthropic client. Default: `new Anthropic()` (ANTHROPIC_API_KEY or the `ant auth login` profile). */
  createClient?: () => AnthropicLike;
  /** Aggregate loader. Default: loadSummary from lib/analytics/server. */
  load?: (filters: DashboardFilters) => Promise<DashboardSummary>;
}

/** Cost guard: one generation at a time per server process. */
let inFlight = false;

export function isGenerating(): boolean {
  return inFlight;
}

export async function generateSummary(filters: DashboardFilters, deps: GenerateDeps = {}): Promise<GenerateResult> {
  const cfg = getAiConfig();
  if (cfg.mode === "off") return { kind: "not_configured" };
  if (inFlight) return { kind: "busy" };
  inFlight = true; // set synchronously, before the first await, so a concurrent call sees it
  const modelForRow = cfg.mode === "mock" ? MOCK_MODEL_ID : cfg.model;
  let snapshot: AiSnapshot | null = null;
  try {
    try {
      const summary = await (deps.load ?? loadSummary)(filters);
      snapshot = buildSnapshot(summary);

      if (cfg.mode === "mock") {
        const record = await insertSummary({
          filters,
          model: MOCK_MODEL_ID,
          input: snapshot,
          output: buildMockSummary(snapshot),
          input_tokens: null,
          output_tokens: null,
          status: "mock",
          error: null,
        });
        return { kind: "ok", summary: record };
      }

      const client = deps.createClient ? deps.createClient() : new Anthropic();
      const res = await callClaude(client, snapshot, cfg.model);
      const record = await insertSummary({
        filters,
        model: res.model,
        input: snapshot,
        output: res.output,
        input_tokens: res.inputTokens,
        output_tokens: res.outputTokens,
        status: "ok",
        error: null,
      });
      return { kind: "ok", summary: record };
    } catch (e) {
      const message = describeError(e);
      console.error("ai-summary: generation failed:", message);
      // If storing the error row fails too, this throws and the route answers 500.
      const record = await insertSummary({
        filters,
        model: modelForRow,
        input: snapshot,
        output: null,
        input_tokens: null,
        output_tokens: null,
        status: "error",
        error: message,
      });
      return { kind: "error", error: message, summary: record };
    }
  } finally {
    inFlight = false;
  }
}
