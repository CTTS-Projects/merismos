import { z } from "zod";
import { completeRun, failRun, saveInputs, startRun } from "@/lib/data/research-store";
import { StoreError } from "@/lib/data/analysis-store";
import { normalizeWebsiteUrl } from "@/lib/analysis/url-safety";
import { integrationStatus } from "@/lib/env";
import { ndjsonResponse } from "@/lib/ndjson";
import { ResearchError } from "@/lib/research/claude";
import { compareCompetitors, finalizeCompetitors, MAX_COMPETITORS, readCompetitors } from "@/lib/research/competitors";
import { routeContext, twinContext } from "@/lib/research/route-context";
import { sampleCompetitors } from "@/lib/research/samples";
import type { CompetitorResearch } from "@/lib/research/types";

export const maxDuration = 300;

const requestSchema = z.object({ domains: z.array(z.string().max(253)).min(1).max(MAX_COMPETITORS), company: z.string().max(200).optional() });

/** POST /api/research/competitors → NDJSON: reads each competitor's site and compares it with your twin. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: `Add between 1 and ${MAX_COMPETITORS} competitor websites.` }, { status: 400 });
  const domains = [...new Set(parsed.data.domains.map((value) => normalizeWebsiteUrl(value)?.hostname.replace(/^www\./, "")).filter((value): value is string => Boolean(value)))];
  if (domains.length === 0) return Response.json({ error: "Those don't look like website addresses, such as rival.com." }, { status: 400 });

  if (!integrationStatus().anthropic) {
    return ndjsonResponse<CompetitorResearch>(async (send) => send({ type: "result", result: sampleCompetitors() }), String);
  }
  const context = await routeContext();
  if (context instanceof Response) return context;

  return ndjsonResponse<CompetitorResearch>(async (send) => {
    const twin = context.saved ? await twinContext(context.workspace) : null;
    const company = twin?.company || parsed.data.company || "Your company";
    if (context.saved) await saveInputs(context.supabase, context.workspace.id, "competitors", domains);
    const runId = context.saved ? await startRun(context.supabase, context.workspace.id, "competitors", { domains }) : null;
    try {
      const reads = await readCompetitors(domains, (message) => send({ type: "progress", message }));
      send({ type: "progress", message: `Comparing ${reads.filter((read) => read.pages.length).length} competitors with ${company}` });
      const { draft, usage } = await compareCompetitors({ company, summary: twin?.summary ?? "", claims: twin?.approvedClaims ?? [] }, reads);
      const result: CompetitorResearch = { mode: "live", createdAt: new Date().toISOString(), saved: null, usage, ...finalizeCompetitors(company, draft, reads) };
      if (context.saved && runId) {
        await completeRun(context.supabase, context.workspace.id, runId, "competitors", result, usage);
        result.saved = { runId };
      } else if (!context.saved) result.saveNote = context.note;
      send({ type: "result", result });
    } catch (error) {
      if (context.saved && runId) await failRun(context.supabase, context.workspace.id, runId, "competitors", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof ResearchError || error instanceof StoreError) return error.message;
  console.error("[research/competitors]", error);
  return "The comparison failed unexpectedly. Try again.";
}
