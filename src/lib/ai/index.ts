import type * as z from "zod/v4";
import { aiProvider } from "@/lib/env";
import { claudeSearch, claudeStructured } from "./claude.ts";
import { AiError, providerName, type Provider, type SearchAnswer, type SearchRequest, type StructuredRequest, type Usage } from "./core.ts";
import { grokSearch, grokStructured } from "./grok.ts";

/**
 * The one place the app asks an AI for anything. Claude does the work when
 * ANTHROPIC_API_KEY is set, Grok when only XAI_API_KEY is (see aiProvider).
 * Every caller gets checked, typed output and the cost of the call.
 */

export { AiError, addUsage, providerName, type Provider, type Usage } from "./core.ts";

function activeProvider(): Provider {
  const provider = aiProvider();
  if (!provider) throw new AiError("Add an AI key to .env.local first (XAI_API_KEY or ANTHROPIC_API_KEY).");
  return provider;
}

/** The name of the AI doing the work, for messages on screen. */
export function activeAiName(): string {
  const provider = aiProvider();
  return provider ? providerName(provider) : "AI";
}

export async function generate<S extends z.ZodType>(request: StructuredRequest<S>): Promise<{ data: z.infer<S>; usage: Usage }> {
  return activeProvider() === "grok" ? grokStructured(request) : claudeStructured(request);
}

/** A web-searched answer from a specific assistant, or from the active one. */
export async function searchAnswer(request: SearchRequest, provider: Provider = activeProvider()): Promise<SearchAnswer> {
  return provider === "grok" ? grokSearch(request) : claudeSearch(request);
}
