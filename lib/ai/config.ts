import type { AiMode } from "@/lib/analytics/types";

/**
 * AI summary configuration (LOCAL-BUILD-PLAN.md §9, "Enabled rule").
 *
 * Precedence, first match wins:
 *   1. AI_SUMMARY_MOCK=1            -> "mock"  (no API call; wins even when a key is set,
 *                                              so the mock can be tried safely at any time)
 *   2. ANTHROPIC_API_KEY non-empty  -> "live"
 *   3. ANTHROPIC_USE_CLI_LOGIN=1    -> "live"  (the founder ran `ant auth login`; the SDK's
 *                                              zero-arg client picks that profile up itself)
 *   4. otherwise                    -> "off"
 *
 * Env is read at call time (never at module load) so tests can change it.
 */

export const DEFAULT_MODEL = "claude-opus-5-5";

/** Model id stored in ai_summaries.model for mock rows. */
export const MOCK_MODEL_ID = "mock";

export interface AiConfig {
  mode: AiMode;
  enabled: boolean;
  /** Model used for live calls (ANTHROPIC_MODEL or the default). */
  model: string;
}

function flag(name: string): boolean {
  return (process.env[name] ?? "").trim() === "1";
}

export function getAiMode(): AiMode {
  if (flag("AI_SUMMARY_MOCK")) return "mock";
  if ((process.env.ANTHROPIC_API_KEY ?? "").trim() !== "") return "live";
  if (flag("ANTHROPIC_USE_CLI_LOGIN")) return "live";
  return "off";
}

export function getAiModel(): string {
  const m = (process.env.ANTHROPIC_MODEL ?? "").trim();
  return m === "" ? DEFAULT_MODEL : m;
}

export function getAiConfig(): AiConfig {
  const mode = getAiMode();
  return { mode, enabled: mode !== "off", model: getAiModel() };
}
