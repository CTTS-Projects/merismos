import * as z from "zod/v4";
import { roundCost, type Citation } from "./core.ts";

/**
 * Pure helpers for xAI's Responses API: the JSON schema it is sent, reading
 * what comes back, and turning errors into plain sentences.
 */

// USD per million tokens, used only if xAI doesn't report the cost itself.
const FALLBACK_PRICE = { input: 2, output: 6 };

/** A Zod schema as the strict JSON schema xAI's structured outputs expect. */
export function strictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  return json;
}

export type GrokResponse = {
  model?: string;
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output?: {
    type: string;
    content?: { type: string; text?: string; refusal?: string; annotations?: { type: string; url?: string }[] }[];
  }[];
  usage?: { input_tokens?: number; output_tokens?: number; cost_in_usd_ticks?: number } | null;
};

/**
 * Requests are streamed so long answers keep the connection busy; the last
 * event carries the whole response. Returns it, or the error xAI reported.
 */
export function finalResponse(stream: string): { response: GrokResponse } | { error: string } {
  let final: GrokResponse | null = null;
  for (const block of stream.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") continue;
    let event: { type?: string; response?: GrokResponse & { error?: { message?: string } | null }; message?: string; error?: { message?: string } };
    try {
      event = JSON.parse(data);
    } catch {
      continue;
    }
    if (event.type === "error") return { error: event.message ?? event.error?.message ?? "Grok stopped with an error." };
    if (event.type === "response.failed") return { error: event.response?.error?.message ?? "Grok couldn't finish the answer." };
    if ((event.type === "response.completed" || event.type === "response.incomplete") && event.response) final = event.response;
  }
  return final ? { response: final } : { error: "The answer from Grok was cut off. Try again." };
}

export type GrokOutput = {
  text: string;
  refusal: string | null;
  incomplete: string | null;
  citations: Citation[];
  searches: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export function readGrokResponse(data: GrokResponse): GrokOutput {
  const texts: string[] = [];
  const citations: Citation[] = [];
  let refusal: string | null = null;
  let searches = 0;
  for (const item of data.output ?? []) {
    // Web searches show as web_search_call; X searches as custom_tool_call.
    if (item.type === "web_search_call" || item.type === "custom_tool_call") searches += 1;
    if (item.type !== "message") continue;
    for (const part of item.content ?? []) {
      if (part.type === "refusal") refusal = part.refusal ?? "Declined.";
      if (part.type !== "output_text") continue;
      texts.push(part.text ?? "");
      for (const note of part.annotations ?? []) {
        // xAI's citation titles are just numbers, so show the address instead.
        if (note.type === "url_citation" && note.url) citations.push({ url: note.url, title: note.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") });
      }
    }
  }
  const inputTokens = data.usage?.input_tokens ?? 0;
  const outputTokens = data.usage?.output_tokens ?? 0;
  const ticks = data.usage?.cost_in_usd_ticks;
  // One tick is a ten-billionth of a dollar.
  const costUsd = ticks ? ticks / 10_000_000_000 : (inputTokens * FALLBACK_PRICE.input + outputTokens * FALLBACK_PRICE.output) / 1_000_000;
  return {
    text: texts.join("\n").trim(),
    refusal,
    incomplete: data.status === "incomplete" ? data.incomplete_details?.reason ?? "incomplete" : null,
    citations,
    searches,
    inputTokens,
    outputTokens,
    costUsd: roundCost(costUsd),
  };
}

/** Turns an xAI error response into a sentence the person can act on. */
export function grokErrorMessage(status: number, body: string, model: string): string {
  let detail = body;
  try {
    const parsed = JSON.parse(body) as { error?: string | { message?: string }; message?: string };
    detail = (typeof parsed.error === "string" ? parsed.error : parsed.error?.message) ?? parsed.message ?? body;
  } catch {
    // Not JSON; use the text as it is.
  }
  detail = detail.replace(/\s+/g, " ").trim().slice(0, 200);
  if (/credit|billing|spending limit|insufficient|balance/i.test(detail)) return "Your xAI account is out of credit. Add credit at console.x.ai → Billing.";
  if (status === 401 || /api key|unauthori[sz]ed/i.test(detail)) return "xAI rejected the API key. Check XAI_API_KEY in .env.local.";
  if (status === 403) return `xAI refused the request: ${detail || "permission denied"}.`;
  if (status === 404 || (/model/i.test(detail) && /not (found|exist)/i.test(detail))) return `xAI doesn't recognise the model "${model}". Clear XAI_MODEL in .env.local to use the default.`;
  if (status === 429) return "xAI's rate limit was reached. Try again in a minute.";
  if (status >= 500) return `xAI returned an error (${status}). Try again shortly.`;
  return `Grok couldn't process the request${detail ? `: ${detail}` : "."}`;
}
