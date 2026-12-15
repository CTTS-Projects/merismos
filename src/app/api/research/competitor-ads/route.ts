import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getConnection } from "@/lib/data/connections";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { ndjsonResponse } from "@/lib/ndjson";
import { ResearchError } from "@/lib/research/common";
import { AdLibraryError, findCompetitorAds, readCompetitorAds, type CompetitorAdsResult } from "@/lib/research/competitor-ads";
import { routeContext, twinContext } from "@/lib/research/route-context";
import { sampleCompetitorAds } from "@/lib/research/samples";
import type { CompetitorResearch } from "@/lib/research/types";

export const maxDuration = 120;

/** POST /api/research/competitor-ads → NDJSON: competitors' live Facebook and Instagram ads, and what they say. */
export async function POST() {
  if (!integrationStatus().ai) return ndjsonResponse<CompetitorAdsResult>(async (send) => send({ type: "result", result: sampleCompetitorAds() }), String);
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return ndjsonResponse<CompetitorAdsResult>(async (send) => send({ type: "result", result: sampleCompetitorAds() }), String);

  return ndjsonResponse<CompetitorAdsResult>(async (send) => {
    const { supabase, workspace } = context;
    const [competitors, meta, twin] = await Promise.all([
      latestRun<CompetitorResearch>(workspace.id, "competitors"),
      getConnection(supabase, workspace.id, "meta"),
      twinContext(workspace),
    ]);
    const names = competitors?.result.competitors.map((competitor) => competitor.name).filter(Boolean) ?? [];
    if (names.length === 0) throw new ResearchError("Find your competitors first (above), then look at their ads.");
    if (!meta.connection || meta.connection.status === "expired") throw new ResearchError("Connect Facebook & Instagram on Ads first: Merismos reads the Ad Library with your own Meta login.");

    const runId = await startRun(supabase, workspace.id, "competitor_ads", { competitors: names.length });
    try {
      send({ type: "progress", message: `Looking up ${Math.min(6, names.length)} competitors in Meta's Ad Library` });
      const found = await findCompetitorAds(meta.token, names);
      send({ type: "progress", message: "Reading their ads" });
      const { themes, gaps, usage } = await readCompetitorAds(found, { company: twin.company, approvedClaims: twin.approvedClaims });
      const result: CompetitorAdsResult = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, competitors: found, themes, gaps, checkedAt: new Date().toISOString() };
      await completeRun(supabase, workspace.id, runId, "competitor_ads", result, usage);
      send({ type: "result", result });
    } catch (error) {
      await failRun(supabase, workspace.id, runId, "competitor_ads", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof AiError || error instanceof StoreError || error instanceof ResearchError || error instanceof AdLibraryError) return error.message;
  console.error("[research/competitor-ads]", error);
  return "Looking up their ads failed unexpectedly. Try again.";
}
