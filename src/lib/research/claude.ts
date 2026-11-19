import type { Usage } from "./types.ts";

/** Model, prices and usage accounting shared by the research tools. */

export const RESEARCH_MODEL = "claude-opus-5-5";
// USD per million tokens (input, output), and per web search.
const PRICE_PER_MTOK = { input: 4, output: 20 };
const PRICE_PER_SEARCH = 0.01;

export class ResearchError extends Error {}

type ApiUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

export function usageOf(model: string, usage: ApiUsage): Usage {
  const inputTokens = usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
  const outputTokens = usage.output_tokens;
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  return { model, inputTokens, outputTokens, searches, costUsd: costOf(inputTokens, outputTokens, searches) };
}

export function addUsage(a: Usage | undefined, b: Usage): Usage {
  if (!a) return b;
  const inputTokens = a.inputTokens + b.inputTokens;
  const outputTokens = a.outputTokens + b.outputTokens;
  const searches = a.searches + b.searches;
  return { model: a.model, inputTokens, outputTokens, searches, costUsd: round(a.costUsd + b.costUsd) };
}

function costOf(input: number, output: number, searches: number): number {
  return round((input * PRICE_PER_MTOK.input + output * PRICE_PER_MTOK.output) / 1_000_000 + searches * PRICE_PER_SEARCH);
}

function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
