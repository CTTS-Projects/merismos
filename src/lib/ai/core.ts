import type * as z from "zod/v4";

/**
 * Shapes shared by both AI providers (Claude and Grok). Pure: no keys or
 * network here, so the tests can import it directly.
 */

export type Provider = "claude" | "grok";

export type Usage = { model: string; inputTokens: number; outputTokens: number; searches: number; costUsd: number };

export type Effort = "low" | "medium" | "high";

/** An error whose message is written for the person using the app. */
export class AiError extends Error {}

export type StructuredRequest<S extends z.ZodType> = {
  schema: S;
  /** Short name for the output, letters and underscores only. */
  name: string;
  system?: string;
  prompt: string;
  effort: Effort;
  maxTokens: number;
  /** Shown when the answer is cut off, e.g. "Try with fewer items." */
  tooLong?: string;
};

/** `x: true` also searches posts on X (Grok only; Claude searches the web). */
export type SearchRequest = { system?: string; prompt: string; maxTokens?: number; x?: boolean };

export type Citation = { url: string; title: string };

export type SearchAnswer = { text: string; citations: Citation[]; usage?: Usage };

export const BAD_FORMAT = "The answer came back in an unexpected format. Try again.";

export function providerName(provider: Provider): string {
  return provider === "grok" ? "Grok" : "Claude";
}

export function addUsage(a: Usage | undefined, b: Usage): Usage {
  if (!a) return b;
  return {
    model: a.model,
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    searches: a.searches + b.searches,
    costUsd: roundCost(a.costUsd + b.costUsd),
  };
}

export function roundCost(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}
