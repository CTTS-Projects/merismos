import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { ndjsonResponse } from "@/lib/ndjson";
import { publicityContext } from "@/lib/publicity/context";
import { PUBLICITY_LIMITS, type MediaListResult } from "@/lib/publicity/rules";
import { sampleMediaList } from "@/lib/publicity/samples";
import { findJournalists } from "@/lib/publicity/write";
import { routeContext } from "@/lib/research/route-context";

export const maxDuration = 300;

const requestSchema = z.object({ news: z.string().trim().max(PUBLICITY_LIMITS.news).default("") });

/** POST /api/publicity/journalists → NDJSON: who covers this market, with a pitch for each. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Keep the news under 600 characters." }, { status: 400 });
  const news = parsed.data.news;

  if (!integrationStatus().ai) return ndjsonResponse<MediaListResult>(async (send) => send({ type: "result", result: sampleMediaList() }), String);
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return ndjsonResponse<MediaListResult>(async (send) => send({ type: "result", result: sampleMediaList() }), String);

  return ndjsonResponse<MediaListResult>(async (send) => {
    const workspaceId = context.workspace.id;
    send({ type: "progress", message: "Reading what Merismos knows about your business" });
    const business = await publicityContext(context.supabase, context.workspace);
    const runId = await startRun(context.supabase, workspaceId, "media_list", { news: Boolean(news), competitors: business.competitors.length });
    try {
      const { journalists, sources, usage } = await findJournalists(business, news, (message) => send({ type: "progress", message }));
      const result: MediaListResult = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, news, journalists, sources };
      await completeRun(context.supabase, workspaceId, runId, "media_list", result, usage);
      send({ type: "result", result });
    } catch (error) {
      await failRun(context.supabase, workspaceId, runId, "media_list", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof AiError || error instanceof StoreError) return error.message;
  console.error("[publicity/journalists]", error);
  return "Finding journalists failed unexpectedly. Try again.";
}
