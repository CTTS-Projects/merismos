import { z } from "zod";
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
import { brandVoiceFor } from "@/lib/brand/store";

export const maxDuration = 120;

const requestSchema = z.object({
  platform: z.enum(["meta", "google", "tiktok", "x", "linkedin", "microsoft"]).default("meta"),
  revise: z.object({ campaignId: z.string().max(60), campaignName: z.string().max(200), problem: z.string().max(300) }).optional(),
});

/** POST /api/ads/drafts → AdDrafts for one platform, written from approved facts, customer words and open angles. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "That request isn't valid." }, { status: 400 });
  const { platform, revise } = parsed.data;
  const label = { platform, ...(revise ? { revise: { campaignId: revise.campaignId, campaignName: revise.campaignName } } : {}) };
  if (!integrationStatus().ai) return Response.json({ ...sampleDrafts(), ...label });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ ...sampleDrafts(), ...label });

  const workspaceId = context.workspace.id;
  const [twin, knowledge, customers, competitors] = await Promise.all([
    twinContext(context.workspace),
    getKnowledge(workspaceId),
    latestRun<CustomerResearch>(workspaceId, "customers"),
    latestRun<CompetitorResearch>(workspaceId, "competitors"),
  ]);

  let runId: string | null = null;
  try {
    runId = await startRun(context.supabase, workspaceId, "ad_drafts", { approvedClaims: twin.approvedClaims.length, platform, revise: revise?.campaignId ?? null });
    const { drafts, usage } = await writeDrafts({
      platform,
      revise: revise ? { campaignName: revise.campaignName, problem: revise.problem } : undefined,
      company: twin.company,
      summary: twin.summary,
      buyer: twin.buyer,
      approvedClaims: twin.approvedClaims,
      voice: await brandVoiceFor(context.supabase, workspaceId),
      neverClaim: knowledge?.twin.neverClaim ?? [],
      hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
      angles: competitors?.result.anglesToOwn.map((angle) => angle.angle) ?? [],
      avoid: competitors?.result.avoid ?? [],
    });
    const result: AdDrafts = { mode: "live", createdAt: new Date().toISOString(), drafts, usage: { model: usage.model, costUsd: usage.costUsd }, ...label };
    await completeRun(context.supabase, workspaceId, runId, "ad_drafts", result, usage);
    return Response.json(result);
  } catch (error) {
    const message = error instanceof AiError || error instanceof StoreError ? error.message : "Writing ads failed. Try again.";
    if (!(error instanceof AiError || error instanceof StoreError)) console.error("[ads/drafts]", error);
    if (runId) await failRun(context.supabase, workspaceId, runId, "ad_drafts", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
