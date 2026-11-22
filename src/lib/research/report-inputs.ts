import type { SupabaseClient } from "@supabase/supabase-js";
import { adsState, platformReady, type LiveAdPlatform } from "@/lib/ads/check";
import { getKnowledge } from "@/lib/data/knowledge";
import { latestRun, recentRuns } from "@/lib/data/research-store";
import type { ReportInputs } from "./report.ts";
import type { CompetitorResearch, CustomerResearch, TrackingResult, VisibilityResult } from "./types.ts";

/** The newest saved results for one workspace, plus a live check of each connected ad platform. */
export async function gatherReportInputs(workspaceId: string, client?: SupabaseClient): Promise<ReportInputs> {
  const [knowledge, visibilityRuns, customers, competitors, tracking] = await Promise.all([
    getKnowledge(workspaceId, client),
    recentRuns<VisibilityResult>(workspaceId, "visibility", 2, client),
    latestRun<CustomerResearch>(workspaceId, "customers", client),
    latestRun<CompetitorResearch>(workspaceId, "competitors", client),
    latestRun<TrackingResult>(workspaceId, "tracking", client),
  ]);
  const ads: NonNullable<ReportInputs["ads"]> = [];
  if (client) {
    const platforms = (["meta", "google"] as LiveAdPlatform[]).filter(platformReady);
    for (const platform of platforms) {
      try {
        const state = await adsState(client, workspaceId, platform);
        if (state.state === "ok") ads.push(state.check);
      } catch (error) {
        console.error(`[report] ${platform} ads check failed`, error);
      }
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
