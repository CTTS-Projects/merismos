import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { brandVoiceText, getBrandKit } from "@/lib/brand/store";
import { pickSource } from "@/lib/growth/like-rules";
import { sampleLikeThis, writeLikeThis } from "@/lib/growth/like-this";
import { sampleContent } from "@/lib/growth/samples";
import type { ContentResearch, LikeThisResult } from "@/lib/growth/types";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CustomerResearch } from "@/lib/research/types";

export const maxDuration = 120;

const requestSchema = z.object({
  runId: z.string().uuid().nullable(),
  kind: z.enum(["trend", "competitor"]),
  index: z.number().int().min(0).max(9),
});

/** POST /api/content/like → LikeThisResult: three of your own posts modelled on one from the saved Content run. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Pick a post from the list first." }, { status: 400 });
  const { runId, kind, index } = parsed.data;

  const sample = (): Response => {
    const picked = pickSource(sampleContent(), kind, index);
    if (!picked) return Response.json({ error: "That post isn't in the list any more. Reload the page." }, { status: 404 });
    const result: LikeThisResult = { mode: "development", createdAt: new Date().toISOString(), saved: null, contentRunId: runId, source: picked.source, versions: sampleLikeThis() };
    return Response.json(result);
  };
  if (!integrationStatus().ai) return sample();
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved || !runId) return sample();

  const workspaceId = context.workspace.id;
  // The post comes from the saved run, never from the browser.
  const { data: run } = await context.supabase.from("research_runs").select("result").eq("workspace_id", workspaceId).eq("id", runId).eq("kind", "content").eq("status", "complete").maybeSingle();
  const picked = run ? pickSource(run.result as ContentResearch, kind, index) : null;
  if (!picked) return Response.json({ error: "That post isn't in the list any more. Reload the page." }, { status: 404 });

  const [twin, knowledge, customers, kit] = await Promise.all([
    twinContext(context.workspace),
    getKnowledge(workspaceId),
    latestRun<CustomerResearch>(workspaceId, "customers"),
    getBrandKit(context.supabase, workspaceId).catch(() => null),
  ]);

  let savedId: string | null = null;
  try {
    savedId = await startRun(context.supabase, workspaceId, "content_like", { contentRunId: runId, kind, index });
    const { versions, usage } = await writeLikeThis(
      {
        company: twin.company,
        summary: twin.summary,
        buyer: twin.buyer,
        approvedClaims: twin.approvedClaims,
        neverClaim: knowledge?.twin.neverClaim ?? [],
        hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
        voice: kit ? brandVoiceText(kit) : "",
        channels: (run!.result as ContentResearch).filters?.platforms ?? [],
      },
      picked,
    );
    const result: LikeThisResult = { mode: "live", createdAt: new Date().toISOString(), saved: { runId: savedId }, usage, contentRunId: runId, source: picked.source, versions };
    await completeRun(context.supabase, workspaceId, savedId, "content_like", result, usage);
    return Response.json(result);
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError;
    if (!known) console.error("[content/like]", error);
    const message = known ? error.message : "Writing your versions failed. Try again.";
    if (savedId) await failRun(context.supabase, workspaceId, savedId, "content_like", message).catch(() => {});
    return Response.json({ error: message }, { status: known ? 400 : 500 });
  }
}
