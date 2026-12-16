import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import type { CompetitorAdsResult } from "@/lib/research/competitor-ads-rules";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CompetitorResearch, CustomerResearch } from "@/lib/research/types";
import { sampleVideoScripts, writeVideoScripts, type VideoScriptsResult } from "@/lib/video/write";
import { brandVoiceFor } from "@/lib/brand/store";

export const maxDuration = 120;

const requestSchema = z.object({ goal: z.string().trim().max(200).optional().default("") });

/** POST /api/ads/video/write → { result }: three short video ad scripts from approved facts. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Keep what the video is for under 200 characters." }, { status: 400 });
  if (!integrationStatus().ai) return Response.json({ result: sampleVideoScripts() });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ result: sampleVideoScripts() });

  const { supabase, workspace } = context;
  const [twin, knowledge, customers, competitors, ads] = await Promise.all([
    twinContext(workspace),
    getKnowledge(workspace.id),
    latestRun<CustomerResearch>(workspace.id, "customers"),
    latestRun<CompetitorResearch>(workspace.id, "competitors"),
    latestRun<CompetitorAdsResult>(workspace.id, "competitor_ads").catch(() => null),
  ]);
  let runId: string | null = null;
  try {
    runId = await startRun(supabase, workspace.id, "video_scripts", { goal: parsed.data.goal, approvedClaims: twin.approvedClaims.length });
    const { scripts, usage } = await writeVideoScripts({
      company: twin.company,
      summary: twin.summary,
      buyer: twin.buyer,
      approvedClaims: twin.approvedClaims,
      voice: await brandVoiceFor(supabase, workspace.id),
      neverClaim: knowledge?.twin.neverClaim ?? [],
      hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
      angles: competitors?.result.anglesToOwn.map((angle) => angle.angle) ?? [],
      gaps: ads?.result.gaps ?? [],
      goal: parsed.data.goal,
    });
    const result: VideoScriptsResult = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, scripts, company: twin.company, domain: twin.domain, goal: parsed.data.goal };
    await completeRun(supabase, workspace.id, runId, "video_scripts", result, usage);
    return Response.json({ result });
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError;
    const message = known ? error.message : "Writing the scripts failed. Try again.";
    if (!known) console.error("[ads/video/write]", error);
    if (runId) await failRun(supabase, workspace.id, runId, "video_scripts", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
