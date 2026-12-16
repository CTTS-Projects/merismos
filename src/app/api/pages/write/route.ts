import { z } from "zod";
import { AiError } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { audit } from "@/lib/data/connections";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { insertDraft } from "@/lib/pages/store";
import { writePage } from "@/lib/pages/write";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CompetitorResearch, CustomerResearch } from "@/lib/research/types";
import { brandVoiceFor } from "@/lib/brand/store";

export const maxDuration = 120;

const requestSchema = z.object({ goal: z.string().trim().min(3, "Say what the page is for, e.g. “book a call”.").max(200) });

/** POST /api/pages/write → { id }: writes two versions of a landing page from approved facts and saves it as a draft. */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Say what the page is for." }, { status: 400 });
  if (!integrationStatus().ai) return Response.json({ error: "Add your AI key first, or press “Start from a blank page”." }, { status: 400 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: context.note ?? "Sign in to make landing pages." }, { status: 400 });

  const { supabase, workspace } = context;
  const [twin, knowledge, customers, competitors] = await Promise.all([
    twinContext(workspace),
    getKnowledge(workspace.id),
    latestRun<CustomerResearch>(workspace.id, "customers"),
    latestRun<CompetitorResearch>(workspace.id, "competitors"),
  ]);
  let runId: string | null = null;
  try {
    runId = await startRun(supabase, workspace.id, "landing_page", { goal: parsed.data.goal, approvedClaims: twin.approvedClaims.length });
    const { page, usage } = await writePage({
      company: twin.company,
      summary: twin.summary,
      buyer: twin.buyer,
      approvedClaims: twin.approvedClaims,
      voice: await brandVoiceFor(supabase, workspace.id),
      neverClaim: knowledge?.twin.neverClaim ?? [],
      hooks: customers?.result.hooks.map((hook) => hook.text) ?? [],
      angles: competitors?.result.anglesToOwn.map((angle) => angle.angle) ?? [],
      goal: parsed.data.goal,
    });
    const created = await insertDraft(supabase, workspace.id, { name: page.name, versions: page.versions });
    if ("error" in created) throw new StoreError(created.error);
    await completeRun(supabase, workspace.id, runId, "landing_page", { pageId: created.id, unapproved: page.unapproved }, usage);
    await audit(supabase, workspace.id, "pages.created", { pageId: created.id, by: "ai" });
    return Response.json({ id: created.id, unapproved: page.unapproved });
  } catch (error) {
    const message = error instanceof AiError || error instanceof StoreError ? error.message : "Writing the page failed. Try again.";
    if (!(error instanceof AiError || error instanceof StoreError)) console.error("[pages/write]", error);
    if (runId) await failRun(supabase, workspace.id, runId, "landing_page", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
