import type { SupabaseClient } from "@supabase/supabase-js";
import { LIVE_PLATFORMS, platformReady, recentAdsState } from "@/lib/ads/check";
import type { AdsCheck } from "@/lib/ads/types";
import { getKnowledge } from "@/lib/data/knowledge";
import { latestRun } from "@/lib/data/research-store";
import type { Workspace } from "@/lib/data/viewer";
import type { CompetitorResearch, CustomerResearch, TrackingResult, VisibilityResult } from "@/lib/research/types";
import type { PlanInputs } from "./readiness";
import type { BestSellerPlan, ContentResearch } from "./types";

/**
 * Everything Merismos knows about one workspace, in one call: the profile,
 * the newest research of each kind, and a recent check of each connected ad
 * platform. Home, Content and the Best-seller plan all start here.
 */
export type GrowthData = PlanInputs & { plan: BestSellerPlan | null; domain: string };

export async function gatherGrowth(workspace: Workspace, supabase: SupabaseClient): Promise<GrowthData> {
  const [knowledge, customers, competitors, visibility, tracking, content, plan] = await Promise.all([
    getKnowledge(workspace.id),
    latestRun<CustomerResearch>(workspace.id, "customers"),
    latestRun<CompetitorResearch>(workspace.id, "competitors"),
    latestRun<VisibilityResult>(workspace.id, "visibility"),
    latestRun<TrackingResult>(workspace.id, "tracking"),
    latestRun<ContentResearch>(workspace.id, "content").catch(() => null),
    latestRun<BestSellerPlan>(workspace.id, "best_seller").catch(() => null),
  ]);

  const ads: AdsCheck[] = [];
  const platforms = LIVE_PLATFORMS.filter(platformReady);
  const states = await Promise.all(platforms.map((platform) => recentAdsState(supabase, workspace.id, platform).catch(() => null)));
  for (const state of states) if (state?.state === "ok") ads.push(state.check);

  const approvedClaims = knowledge?.claims.filter((claim) => claim.status === "approved").map((claim) => claim.statement) ?? [];
  return {
    company: knowledge?.twin.companyName ?? workspace.name,
    domain: workspace.domain ?? "",
    summary: [knowledge?.twin.summary, knowledge?.twin.positioning].filter(Boolean).join(" "),
    buyer: knowledge?.twin.primaryBuyer ?? "",
    segments: knowledge?.segments.map((segment) => segment.name) ?? [],
    approvedClaims,
    neverClaim: knowledge?.twin.neverClaim ?? [],
    profileApproved: knowledge?.twin.status === "approved",
    customers: customers?.result ?? null,
    competitors: competitors?.result ?? null,
    visibility: visibility?.result ?? null,
    tracking: tracking?.result ?? null,
    ads,
    content: content?.result ?? null,
    plan: plan?.result ?? null,
  };
}
