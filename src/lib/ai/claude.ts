import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type * as z from "zod/v4";
import { AiError, BAD_FORMAT, roundCost, type Citation, type SearchAnswer, type SearchRequest, type StructuredRequest, type Usage } from "./core.ts";

/** Claude through the Anthropic SDK. */

export const CLAUDE_MODEL = "claude-opus-5-5";
// USD per million tokens (input, output), and per web search.
const PRICE = { input: 4, output: 20, search: 0.01 };

type ApiUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

function usageOf(model: string, usage: ApiUsage): Usage {
  const inputTokens = usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
  const outputTokens = usage.output_tokens;
  const searches = usage.server_tool_use?.web_search_requests ?? 0;
  const costUsd = (inputTokens * PRICE.input + outputTokens * PRICE.output) / 1_000_000 + searches * PRICE.search;
  return { model, inputTokens, outputTokens, searches, costUsd: roundCost(costUsd) };
}

function describeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "Claude rejected the API key. Check ANTHROPIC_API_KEY.";
  if (error instanceof Anthropic.PermissionDeniedError) return "This Claude API key doesn't have access to the model.";
  if (error instanceof Anthropic.RateLimitError) return "Claude's rate limit was reached. Try again in a minute.";
  if (error instanceof Anthropic.BadRequestError) {
    return /credit balance/i.test(error.message)
      ? "Your Claude API credit balance is too low. Add credit at platform.claude.com."
      : `Claude couldn't process the request: ${error.message}`;
  }
  if (error instanceof Anthropic.APIConnectionError) return "Couldn't reach Claude. Check your connection and try again.";
  if (error instanceof Anthropic.APIError) return `Claude returned an error (${error.status ?? "unknown"}). Try again shortly.`;
  return "The request to Claude failed unexpectedly. Try again.";
}

export async function claudeStructured<S extends z.ZodType>(request: StructuredRequest<S>): Promise<{ data: z.infer<S>; usage: Usage }> {
  const client = new Anthropic();
  let response;
  try {
    response = await client.beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: request.maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: request.effort, format: betaZodOutputFormat(request.schema) },
      ...(request.system ? { system: request.system } : {}),
      messages: [{ role: "user", content: request.prompt }],
    });
  } catch (error) {
    throw new AiError(describeError(error));
  }
  if (response.stop_reason === "refusal") throw new AiError("Claude declined this request.");
  if (response.stop_reason === "max_tokens") throw new AiError(`The answer ran out of room. ${request.tooLong ?? "Try again."}`);
  if (!response.parsed_output) throw new AiError(BAD_FORMAT);
  return { data: response.parsed_output as z.infer<S>, usage: usageOf(response.model, response.usage) };
}

/** An answer with live web search, the way a person would get it from Claude. */
export async function claudeSearch(request: SearchRequest): Promise<SearchAnswer> {
  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: request.prompt }];
  let usage: Usage | undefined;
  const textParts: string[] = [];
  const citations: Citation[] = [];
  try {
    // A long search turn can pause; send it back so the server finishes it.
    for (let turn = 0; turn < 3; turn += 1) {
      const response = await client.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: request.maxTokens ?? 4000,
        output_config: { effort: "low" },
        ...(request.system ? { system: request.system } : {}),
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 3 }],
        messages,
      });
      const turnUsage = usageOf(response.model, response.usage);
      usage = usage
        ? { ...usage, inputTokens: usage.inputTokens + turnUsage.inputTokens, outputTokens: usage.outputTokens + turnUsage.outputTokens, searches: usage.searches + turnUsage.searches, costUsd: roundCost(usage.costUsd + turnUsage.costUsd) }
        : turnUsage;
      for (const block of response.content) {
        if (block.type !== "text") continue;
        textParts.push(block.text);
        for (const citation of block.citations ?? []) {
          if (citation.type === "web_search_result_location") citations.push({ url: citation.url, title: citation.title ?? citation.url });
        }
      }
      if (response.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: response.content });
    }
  } catch (error) {
    throw new AiError(describeError(error));
  }
  return { text: textParts.join("").trim(), citations, usage };
}
