import type { SupabaseClient } from "@supabase/supabase-js";
import { metaAdsState } from "@/lib/ads/check";
import { getKnowledge } from "@/lib/data/knowledge";
import { latestRun, recentRuns } from "@/lib/data/research-store";
import type { ReportInputs } from "./report.ts";
import type { CompetitorResearch, CustomerResearch, TrackingResult, VisibilityResult } from "./types.ts";

/** The newest saved results for one workspace, plus a live ads check when Facebook is connected. */
export async function gatherReportInputs(workspaceId: string, client?: SupabaseClient): Promise<ReportInputs> {
  const [knowledge, visibilityRuns, customers, competitors, tracking] = await Promise.all([
    getKnowledge(workspaceId, client),
    recentRuns<VisibilityResult>(workspaceId, "visibility", 2, client),
    latestRun<CustomerResearch>(workspaceId, "customers", client),
    latestRun<CompetitorResearch>(workspaceId, "competitors", client),
    latestRun<TrackingResult>(workspaceId, "tracking", client),
  ]);
  let ads: ReportInputs["ads"] = null;
  if (client) {
    try {
      const state = await metaAdsState(client, workspaceId);
      ads = state.state === "ok" ? state.check : null;
    } catch (error) {
      console.error("[report] ads check failed", error);
    }
  }
  return {
    knowledge,
    visibility: visibilityRuns?.[0]?.result ?? null,
    previousVisibility: visibilityRuns?.[1]?.result ?? null,
    customers: customers?.result ?? null,
    competitors: competitors?.result ?? null,
    tracking: tracking?.result ?? null,
    ads,
  };
}
