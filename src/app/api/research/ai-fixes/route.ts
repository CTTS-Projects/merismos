import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { ndjsonResponse } from "@/lib/ndjson";
import { writeFixes, type AiFixesResult, type FixPage } from "@/lib/research/ai-fixes";
import { ResearchError } from "@/lib/research/common";
import { routeContext } from "@/lib/research/route-context";
import { sampleAiFixes } from "@/lib/research/samples";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import type { VisibilityResult } from "@/lib/research/types";

export const maxDuration = 180;

/** POST /api/research/ai-fixes → NDJSON: what to change on each important page so AI assistants can quote it. */
export async function POST() {
  if (!integrationStatus().ai) return ndjsonResponse<AiFixesResult>(async (send) => send({ type: "result", result: sampleAiFixes() }), String);
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return ndjsonResponse<AiFixesResult>(async (send) => send({ type: "result", result: sampleAiFixes() }), String);

  return ndjsonResponse<AiFixesResult>(async (send) => {
    const { supabase, workspace } = context;
    send({ type: "progress", message: "Reading your pages, approved facts and AI search results" });
    const [knowledge, visibility, pages] = await Promise.all([
      getKnowledge(workspace.id),
      latestRun<VisibilityResult>(workspace.id, "visibility").catch(() => null),
      latestPages(supabase, workspace.id),
    ]);
    if (!knowledge) throw new ResearchError("Finish step 1 first: Merismos needs to read your website before it can suggest page fixes.");
    if (pages.length === 0) throw new ResearchError("No pages from your website are saved yet. Read your website again in step 1, then try this.");

    const facts = knowledge.claims.filter((claim) => claim.status === "approved").map((claim) => ({ statement: claim.statement, url: claim.source?.url ?? null }));
    const summary = visibility?.result.summary;
    const runId = await startRun(supabase, workspace.id, "ai_fixes", { pages: pages.length, facts: facts.length, visibilityRun: visibility?.id ?? null });
    try {
      send({ type: "progress", message: `Writing fixes for up to ${Math.min(10, pages.length)} pages` });
      const { body, usage } = await writeFixes({
        company: knowledge.twin.companyName || workspace.name,
        domain: workspace.domain ?? "",
        summary: knowledge.twin.summary ?? null,
        buyer: knowledge.twin.primaryBuyer ?? null,
        facts,
        pages,
        gaps: summary?.gaps.map((gap) => ({ question: gap.question, competitors: gap.competitors })) ?? [],
        citedSites: summary?.topDomains.filter((row) => !row.isYou).map((row) => row.domain) ?? [],
      });
      const result: AiFixesResult = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, ...body };
      await completeRun(supabase, workspace.id, runId, "ai_fixes", result, usage);
      send({ type: "result", result });
    } catch (error) {
      await failRun(supabase, workspace.id, runId, "ai_fixes", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

/** The pages saved by the newest website read (not the owner's own answers). */
async function latestPages(supabase: SupabaseServerClient, workspaceId: string): Promise<FixPage[]> {
  const { data, error } = await supabase
    .from("sources")
    .select("url, title, content, analysis_id")
    .eq("workspace_id", workspaceId)
    .eq("kind", "web_page")
    .order("fetched_at", { ascending: false })
    .limit(60);
  if (error) throw new StoreError("Couldn't read your saved pages. Try again.");
  const rows = data ?? [];
  const newest = rows.find((row) => row.analysis_id)?.analysis_id ?? null;
  return rows
    .filter((row) => (newest ? row.analysis_id === newest : true))
    .map((row) => ({ url: String(row.url), title: String(row.title ?? ""), text: String(row.content ?? "") }));
}

function describe(error: unknown): string {
  if (error instanceof AiError || error instanceof StoreError || error instanceof ResearchError) return error.message;
  if (error instanceof Error && error.message === "NO_PAGES") return "None of your saved pages has enough text to work with. Read your website again in step 1.";
  console.error("[research/ai-fixes]", error);
  return "Writing the page fixes failed unexpectedly. Try again.";
}
