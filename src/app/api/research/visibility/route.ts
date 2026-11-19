import { z } from "zod";
import { completeRun, failRun, saveInputs, startRun } from "@/lib/data/research-store";
import { StoreError } from "@/lib/data/analysis-store";
import { integrationStatus } from "@/lib/env";
import { ndjsonResponse } from "@/lib/ndjson";
import { addUsage, ResearchError } from "@/lib/research/claude";
import { routeContext } from "@/lib/research/route-context";
import { sampleVisibility } from "@/lib/research/samples";
import type { Usage, VisibilityResult } from "@/lib/research/types";
import { availableEngines, MAX_QUESTIONS, runPanel } from "@/lib/research/visibility";
import { scoreAnswer, summarise } from "@/lib/research/visibility-score";

export const maxDuration = 300;

const requestSchema = z.object({
  questions: z.array(z.string().trim().min(5).max(300)).min(1).max(MAX_QUESTIONS),
  brand: z.string().trim().min(1).max(120),
  domain: z.string().trim().min(3).max(253),
  competitors: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
});

/** POST /api/research/visibility → NDJSON: asks each AI assistant every question and scores the answers. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: `Add your brand, your domain and 1–${MAX_QUESTIONS} questions.` }, { status: 400 });
  const input = parsed.data;
  const domain = input.domain.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

  if (!integrationStatus().anthropic) {
    return ndjsonResponse<VisibilityResult>(async (send) => send({ type: "result", result: sampleVisibility() }), String);
  }
  const context = await routeContext();
  if (context instanceof Response) return context;

  return ndjsonResponse<VisibilityResult>(async (send) => {
    if (context.saved) await saveInputs(context.supabase, context.workspace.id, "questions", input.questions);
    const engines = availableEngines();
    const runId = context.saved ? await startRun(context.supabase, context.workspace.id, "visibility", { questions: input.questions, engines, competitors: input.competitors }) : null;
    try {
      send({ type: "progress", message: `Asking ${engines.length} assistant${engines.length === 1 ? "" : "s"} ${input.questions.length} questions` });
      const raw = await runPanel(input.questions, engines, (done, total) => send({ type: "progress", message: `${done} of ${total} answers in` }));
      const you = { name: input.brand, domain };
      const competitors = input.competitors.map((name) => ({ name }));
      const answers = raw.map((answer) => scoreAnswer(answer, you, competitors));
      if (answers.every((answer) => answer.error)) throw new ResearchError(answers[0]?.error ?? "No assistant answered.");
      const usage = raw.reduce<Usage | undefined>((total, answer) => (answer.usage ? addUsage(total, answer.usage) : total), undefined);
      const result: VisibilityResult = {
        mode: "live",
        createdAt: new Date().toISOString(),
        saved: null,
        usage,
        brand: input.brand,
        domain,
        competitors: input.competitors,
        engines,
        answers,
        summary: summarise(answers, you, competitors),
      };
      if (context.saved && runId) {
        await completeRun(context.supabase, context.workspace.id, runId, "visibility", result, usage);
        result.saved = { runId };
      } else if (!context.saved) result.saveNote = context.note;
      send({ type: "result", result });
    } catch (error) {
      if (context.saved && runId) await failRun(context.supabase, context.workspace.id, runId, "visibility", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof ResearchError || error instanceof StoreError) return error.message;
  console.error("[research/visibility]", error);
  return "The visibility check failed unexpectedly. Try again.";
}
