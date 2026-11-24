import type * as z from "zod/v4";
import { xaiConfig } from "@/lib/env";
import { AiError, BAD_FORMAT, type Effort, type SearchAnswer, type SearchRequest, type StructuredRequest, type Usage } from "./core.ts";
import { finalResponse, grokErrorMessage, readGrokResponse, strictJsonSchema, type GrokOutput } from "./grok-format.ts";

/**
 * Grok through xAI's Responses API. Requests aren't stored on xAI's side
 * (store: false), since they can include customer reviews and notes.
 */

async function respond(body: Record<string, unknown>): Promise<{ output: GrokOutput; model: string }> {
  const config = xaiConfig();
  if (!config) throw new AiError("Add XAI_API_KEY to .env.local to use Grok.");
  // Models named "non-reasoning" don't take an effort setting.
  if (/non-reasoning/.test(config.model)) delete body.reasoning;
  const request = JSON.stringify({ model: config.model, store: false, stream: true, ...body });
  const signal = AbortSignal.timeout(270_000);

  // One retry if the connection drops; errors xAI reports are not retried.
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetch(`${config.baseUrl}/responses`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json", Accept: "text/event-stream" },
        body: request,
        signal,
        cache: "no-store",
      });
      if (!response.ok) throw new AiError(grokErrorMessage(response.status, await response.text().catch(() => ""), config.model));
      const result = finalResponse(await response.text());
      if ("error" in result) throw new AiError(result.error);
      return { output: readGrokResponse(result.response), model: result.response.model ?? config.model };
    } catch (error) {
      if (error instanceof AiError) throw error;
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      if (!timedOut && attempt === 0) {
        console.warn("[xai] connection dropped, retrying once:", detail);
        continue;
      }
      console.error("[xai] request failed:", detail);
      throw new AiError(timedOut ? "Grok took too long to answer. Try again." : "Couldn't reach xAI. Check your connection and try again.");
    }
  }
}

/**
 * Grok's thinking level for each effort the app asks for. On a real website
 * analysis (Nov 2026), grok-4.7 at "low" confirmed every quote and matched
 * "medium" on specificity, in half the time and two-thirds of the cost.
 */
const GROK_EFFORT: Record<Effort, Effort> = { low: "low", medium: "low", high: "medium" };

function usageOf(output: GrokOutput, model: string): Usage {
  return { model, inputTokens: output.inputTokens, outputTokens: output.outputTokens, searches: output.searches, costUsd: output.costUsd };
}

function input(system: string | undefined, prompt: string) {
  return [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }];
}

export async function grokStructured<S extends z.ZodType>(request: StructuredRequest<S>): Promise<{ data: z.infer<S>; usage: Usage }> {
  const { output, model } = await respond({
    input: input(request.system, request.prompt),
    reasoning: { effort: GROK_EFFORT[request.effort] },
    max_output_tokens: request.maxTokens,
    text: { format: { type: "json_schema", name: request.name, schema: strictJsonSchema(request.schema), strict: true } },
  });
  if (output.refusal) throw new AiError("Grok declined this request.");
  if (output.incomplete) throw new AiError(`The answer ran out of room. ${request.tooLong ?? "Try again."}`);
  let json: unknown;
  try {
    json = JSON.parse(output.text);
  } catch {
    throw new AiError(BAD_FORMAT);
  }
  const parsed = request.schema.safeParse(json);
  if (!parsed.success) throw new AiError(BAD_FORMAT);
  return { data: parsed.data as z.infer<S>, usage: usageOf(output, model) };
}

/** An answer with live web search (and X search when asked), the way a person would get it from Grok. */
export async function grokSearch(request: SearchRequest): Promise<SearchAnswer> {
  const { output, model } = await respond({
    input: input(request.system, request.prompt),
    reasoning: { effort: "low" },
    tools: request.x ? [{ type: "web_search" }, { type: "x_search" }] : [{ type: "web_search" }],
    include: ["no_inline_citations"],
    ...(request.maxTokens ? { max_output_tokens: request.maxTokens } : {}),
  });
  if (output.refusal && !output.text) throw new AiError("Grok declined this question.");
  return { text: output.text, citations: output.citations, usage: usageOf(output, model) };
}
