import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { completeRun, failRun, getInputs, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { researchContent } from "@/lib/growth/content";
import { gatherGrowth } from "@/lib/growth/gather";
import { sampleContent } from "@/lib/growth/samples";
import { CONTENT_PLATFORMS, type ContentResearch } from "@/lib/growth/types";
import { ndjsonResponse } from "@/lib/ndjson";
import { routeContext } from "@/lib/research/route-context";
import { brandVoiceFor } from "@/lib/brand/store";

export const maxDuration = 300;

const requestSchema = z.object({
  focus: z.string().max(200).optional(),
  competitors: z.array(z.string().trim().min(1).max(120)).max(6).optional(),
  platforms: z.array(z.enum(CONTENT_PLATFORMS)).max(CONTENT_PLATFORMS.length).optional(),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
});

/** POST /api/content → NDJSON: searches what's working now, then writes content made for this business. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Check the filters: up to 6 competitors and a focus under 200 characters." }, { status: 400 });
  const focus = parsed.data.focus?.trim() ?? "";
  const { platforms, days } = parsed.data;

  if (!integrationStatus().ai) return ndjsonResponse<ContentResearch>(async (send) => send({ type: "result", result: sampleContent() }), String);
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return ndjsonResponse<ContentResearch>(async (send) => send({ type: "result", result: sampleContent() }), String);

  return ndjsonResponse<ContentResearch>(async (send) => {
    const workspaceId = context.workspace.id;
    send({ type: "progress", message: "Reading what Merismos knows about your business" });
    const [growth, savedCompetitors] = await Promise.all([gatherGrowth(context.workspace, context.supabase), getInputs(workspaceId, "competitors")]);
    const known = growth.competitors?.competitors.filter((item) => !item.error).map((item) => `${item.name} (${item.domain})`) ?? [];
    // The owner's pick wins; otherwise everyone Merismos already knows about.
    const competitors = parsed.data.competitors ?? (known.length ? known : savedCompetitors);
    const runId = await startRun(context.supabase, workspaceId, "content", { focus, competitors, platforms: platforms ?? null, days: days ?? 30 });
    try {
      const { result, usage } = await researchContent(
        {
          company: growth.company,
          domain: growth.domain,
          summary: growth.summary,
          buyer: growth.buyer,
          segments: growth.segments,
          approvedClaims: growth.approvedClaims,
          voice: await brandVoiceFor(context.supabase, workspaceId),
          neverClaim: growth.neverClaim,
          competitors,
          platforms,
          days,
          hooks: growth.customers?.hooks.map((hook) => hook.text) ?? [],
          anglesToOwn: growth.competitors?.anglesToOwn.map((angle) => angle.angle) ?? [],
          focus,
        },
        (message) => send({ type: "progress", message }),
      );
      const research: ContentResearch = { mode: "live", createdAt: new Date().toISOString(), saved: { runId }, usage, ...result };
      await completeRun(context.supabase, workspaceId, runId, "content", research, usage);
      send({ type: "result", result: research });
    } catch (error) {
      await failRun(context.supabase, workspaceId, runId, "content", describe(error)).catch(() => {});
      throw error;
    }
  }, describe);
}

function describe(error: unknown): string {
  if (error instanceof AiError || error instanceof StoreError) return error.message;
  console.error("[content]", error);
  return "Making your content failed unexpectedly. Try again.";
}
