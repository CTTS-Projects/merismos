import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { describeApiError } from "@/lib/analysis/extract";
import { openaiConfig, perplexityConfig } from "@/lib/env";
import { RESEARCH_MODEL, ResearchError, usageOf } from "./claude.ts";
import type { Citation, Engine, Usage } from "./types.ts";

/**
 * AI-answer visibility: asks AI assistants the questions your buyers ask,
 * with web search on, and records what they say and which sites they cite.
 * Answers through an API can differ from what people see in the apps, so
 * the screen labels these as a sample, not a ranking.
 */

export const MAX_QUESTIONS = 30;

const ASSISTANT_PROMPT =
  "You are a helpful assistant. Use web search to give a current, accurate answer. When the question asks for options, name specific products or companies and say briefly why each fits.";

export type RawAnswer = { question: string; engine: Engine; answer: string; citations: Citation[]; error?: string; usage?: Usage };

export function availableEngines(): Engine[] {
  const engines: Engine[] = ["claude"];
  if (openaiConfig()) engines.push("chatgpt");
  if (perplexityConfig()) engines.push("perplexity");
  return engines;
}

export async function ask(engine: Engine, question: string): Promise<RawAnswer> {
  try {
    if (engine === "claude") return await askClaude(question);
    if (engine === "chatgpt") return await askChatGpt(question);
    return await askPerplexity(question);
  } catch (error) {
    const message = error instanceof ResearchError ? error.message : `${engineName(engine)} didn't answer.`;
    return { question, engine, answer: "", citations: [], error: message };
  }
}

export function engineName(engine: Engine): string {
  return engine === "claude" ? "Claude" : engine === "chatgpt" ? "ChatGPT" : "Perplexity";
}

async function askClaude(question: string): Promise<RawAnswer> {
  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: question }];
  let usage: Usage | undefined;
  const textParts: string[] = [];
  const citations: Citation[] = [];

  try {
    // A long search turn can pause; send it back so the server finishes it.
    for (let turn = 0; turn < 3; turn += 1) {
      const response = await client.messages.create({
        model: RESEARCH_MODEL,
        max_tokens: 4000,
        output_config: { effort: "low" },
        system: ASSISTANT_PROMPT,
        tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 3 }],
        messages,
      });
      const turnUsage = usageOf(response.model, response.usage);
      usage = usage
        ? { ...usage, inputTokens: usage.inputTokens + turnUsage.inputTokens, outputTokens: usage.outputTokens + turnUsage.outputTokens, searches: usage.searches + turnUsage.searches, costUsd: usage.costUsd + turnUsage.costUsd }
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
    throw new ResearchError(describeApiError(error));
  }
  return { question, engine: "claude", answer: textParts.join("").trim(), citations, usage };
}

async function askChatGpt(question: string): Promise<RawAnswer> {
  const config = openaiConfig();
  if (!config) throw new ResearchError("Add OPENAI_API_KEY to ask ChatGPT.");
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: config.model, instructions: ASSISTANT_PROMPT, input: question, tools: [{ type: "web_search" }] }),
    signal: AbortSignal.timeout(90_000),
    cache: "no-store",
  });
  if (response.status === 401) throw new ResearchError("OpenAI rejected the API key. Check OPENAI_API_KEY.");
  if (response.status === 404) throw new ResearchError(`OpenAI doesn't recognise the model "${config.model}". Set OPENAI_MODEL to a current model.`);
  if (response.status === 429) throw new ResearchError("OpenAI's rate limit or credit was reached.");
  if (!response.ok) throw new ResearchError(`OpenAI returned an error (${response.status}).`);
  const data = (await response.json()) as {
    output?: { type: string; content?: { type: string; text?: string; annotations?: { type: string; url?: string; title?: string }[] }[] }[];
  };
  const texts: string[] = [];
  const citations: Citation[] = [];
  for (const item of data.output ?? []) {
    if (item.type !== "message") continue;
    for (const part of item.content ?? []) {
      if (part.type !== "output_text") continue;
      texts.push(part.text ?? "");
      for (const note of part.annotations ?? []) {
        if (note.type === "url_citation" && note.url) citations.push({ url: note.url, title: note.title ?? note.url });
      }
    }
  }
  return { question, engine: "chatgpt", answer: texts.join("\n").trim(), citations };
}

async function askPerplexity(question: string): Promise<RawAnswer> {
  const config = perplexityConfig();
  if (!config) throw new ResearchError("Add PERPLEXITY_API_KEY to ask Perplexity.");
  const response = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: config.model, messages: [{ role: "system", content: ASSISTANT_PROMPT }, { role: "user", content: question }] }),
    signal: AbortSignal.timeout(90_000),
    cache: "no-store",
  });
  if (response.status === 401) throw new ResearchError("Perplexity rejected the API key. Check PERPLEXITY_API_KEY.");
  if (response.status === 429) throw new ResearchError("Perplexity's rate limit or credit was reached.");
  if (!response.ok) throw new ResearchError(`Perplexity returned an error (${response.status}).`);
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    citations?: string[];
    search_results?: { url: string; title?: string }[];
  };
  const fromResults = (data.search_results ?? []).map((result) => ({ url: result.url, title: result.title ?? result.url }));
  const citations = fromResults.length ? fromResults : (data.citations ?? []).map((url) => ({ url, title: url }));
  return { question, engine: "perplexity", answer: (data.choices?.[0]?.message?.content ?? "").trim(), citations };
}

/** Runs every question on every engine, a few at a time, reporting progress. */
export async function runPanel(questions: string[], engines: Engine[], onProgress: (done: number, total: number) => void): Promise<RawAnswer[]> {
  const jobs = questions.flatMap((question) => engines.map((engine) => ({ question, engine })));
  const results: RawAnswer[] = new Array(jobs.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const index = next;
      next += 1;
      results[index] = await ask(jobs[index].engine, jobs[index].question);
      done += 1;
      onProgress(done, jobs.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker));
  return results;
}

const QuestionSchema = z.object({
  questions: z.array(z.string()).describe("Questions a buyer would type into an AI assistant"),
});

/** Drafts the buyer questions to track, from the Business Twin. */
export async function draftQuestions(context: { company: string; summary: string; buyer: string; segments: string[]; competitors: string[] }) {
  const client = new Anthropic();
  let response;
  try {
    response = await client.beta.messages.parse({
      model: RESEARCH_MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(QuestionSchema) },
      messages: [
        {
          role: "user",
          content: `Write 25 questions that ${context.buyer || "buyers"} would type into ChatGPT, Claude or Perplexity while looking for what ${context.company} sells.

About the company: ${context.summary}
Target segments: ${context.segments.join("; ") || "not set"}
Known competitors: ${context.competitors.join(", ") || "not set"}

Mix: about 15 unbranded discovery questions ("best tool for...", "how do I..."), 5 comparison questions naming competitors, and 5 questions about the problem itself. Never name ${context.company} in a question. Write them the way a real person would type them.`,
        },
      ],
    });
  } catch (error) {
    throw new ResearchError(describeApiError(error));
  }
  const questions = (response.parsed_output?.questions ?? []).map((question) => question.trim()).filter(Boolean).slice(0, MAX_QUESTIONS);
  return { questions, usage: usageOf(response.model, response.usage) };
}
