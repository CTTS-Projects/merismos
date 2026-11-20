import { AiError } from "@/lib/ai";
import { writeDrafts } from "@/lib/ads/drafts";
import { sampleDrafts } from "@/lib/ads/samples";
import type { AdDrafts } from "@/lib/ads/types";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CompetitorResearch, CustomerResearch } from "@/lib/research/types";

export const maxDuration = 120;

/** POST /api/ads/drafts → AdDrafts written from approved facts, customer words and open angles. */
export async function POST() {
  if (!integrationStatus().ai) return Response.json(sampleDrafts());
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json(sampleDrafts());

  const workspaceId = context.workspace.id;
  const [twin, knowledge, customers, competitors] = await Promise.all([
    twinContext(context.workspace),
    getKnowledge(workspaceId),
    latestRun<CustomerResearch>(workspaceId, "customers"),
    latestRun<CompetitorResearch>(workspaceId, "competitors"),
  ]);

  let runId: string | null = null;
  try {
    runId = await startRun(context.supabase, workspaceId, "ad_drafts", { approvedClaims: twin.approvedClaims.length });
    const { drafts, usage } = await writeDrafts({
      company: twin.company,
      summary: twin.summary,
      buyer: twin.buyer,
      approvedClaims: twin.approvedClaims,
      neverClaim: knowledge?.twin.neverClaim ?? [],
      hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
      angles: competitors?.result.anglesToOwn.map((angle) => angle.angle) ?? [],
      avoid: competitors?.result.avoid ?? [],
    });
    const result: AdDrafts = { mode: "live", createdAt: new Date().toISOString(), drafts, usage: { model: usage.model, costUsd: usage.costUsd } };
    await completeRun(context.supabase, workspaceId, runId, "ad_drafts", result, usage);
    return Response.json(result);
  } catch (error) {
    const message = error instanceof AiError || error instanceof StoreError ? error.message : "Writing ads failed. Try again.";
    if (!(error instanceof AiError || error instanceof StoreError)) console.error("[ads/drafts]", error);
    if (runId) await failRun(context.supabase, workspaceId, runId, "ad_drafts", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
