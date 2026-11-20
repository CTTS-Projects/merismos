import * as z from "zod/v4";
import { generate, searchAnswer } from "@/lib/ai";
import { integrationStatus } from "@/lib/env";
import { ResearchError } from "./common.ts";
import type { Citation, Engine, Usage } from "./types.ts";

/**
 * AI-answer visibility: asks AI assistants the questions your buyers ask,
 * with web search on, and records what they say and which sites they cite.
 * Each assistant whose key is set is asked: Claude (ANTHROPIC_API_KEY) and
 * Grok (XAI_API_KEY). Answers through an API can differ from what people see
 * in the apps, so the screen labels these as a sample, not a ranking.
 */

export const MAX_QUESTIONS = 30;

const ASSISTANT_PROMPT =
  "You are a helpful assistant. Use web search to give a current, accurate answer. When the question asks for options, name specific products or companies and say briefly why each fits.";

export type RawAnswer = { question: string; engine: Engine; answer: string; citations: Citation[]; error?: string; usage?: Usage };

export function availableEngines(): Engine[] {
  const keys = integrationStatus();
  const engines: Engine[] = [];
  if (keys.anthropic) engines.push("claude");
  if (keys.xai) engines.push("grok");
  return engines;
}

export async function ask(engine: Engine, question: string): Promise<RawAnswer> {
  try {
    const { text, citations, usage } = await searchAnswer({ system: ASSISTANT_PROMPT, prompt: question, maxTokens: 4000 }, engine);
    return { question, engine, answer: text, citations, usage };
  } catch (error) {
    const message = error instanceof ResearchError ? error.message : `${engineName(engine)} didn't answer.`;
    return { question, engine, answer: "", citations: [], error: message };
  }
}

export function engineName(engine: Engine): string {
  return engine === "claude" ? "Claude" : "Grok";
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
  const { data, usage } = await generate({
    schema: QuestionSchema,
    name: "buyer_questions",
    effort: "low",
    maxTokens: 4000,
    prompt: `Write 25 questions that ${context.buyer || "buyers"} would type into AI assistants such as ChatGPT, Claude or Grok while looking for what ${context.company} sells.

About the company: ${context.summary}
Target segments: ${context.segments.join("; ") || "not set"}
Known competitors: ${context.competitors.join(", ") || "not set"}

Mix: about 15 unbranded discovery questions ("best tool for...", "how do I..."), 5 comparison questions naming competitors, and 5 questions about the problem itself. Never name ${context.company} in a question. Write them the way a real person would type them.`,
  });
  const questions = data.questions.map((question) => question.trim()).filter(Boolean).slice(0, MAX_QUESTIONS);
  return { questions, usage };
}
