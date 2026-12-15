import { AiError } from "@/lib/ai";
import { getKnowledge } from "@/lib/data/knowledge";
import { completeRun, failRun, latestRun, startRun } from "@/lib/data/research-store";
import { StoreError } from "@/lib/data/analysis-store";
import { integrationStatus } from "@/lib/env";
import { writeFlow } from "@/lib/follow-ups/write";
import { routeContext, twinContext } from "@/lib/research/route-context";
import type { CustomerResearch } from "@/lib/research/types";

export const maxDuration = 90;

/** POST /api/follow-ups/write → { steps }: three follow-up emails from approved facts, for the owner to edit (not saved). */
export async function POST() {
  if (!integrationStatus().ai) return Response.json({ error: "Add your AI key first, or edit the starter emails." }, { status: 400 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: context.note }, { status: 400 });
  const [twin, knowledge, customers] = await Promise.all([
    twinContext(context.workspace),
    getKnowledge(context.workspace.id),
    latestRun<CustomerResearch>(context.workspace.id, "customers"),
  ]);
  const { supabase, workspace } = context;
  let runId: string | null = null;
  try {
    runId = await startRun(supabase, workspace.id, "follow_ups", { approvedClaims: twin.approvedClaims.length });
    const { steps, usage } = await writeFlow({ company: twin.company, summary: twin.summary, buyer: twin.buyer, approvedClaims: twin.approvedClaims, neverClaim: knowledge?.twin.neverClaim ?? [], hooks: customers?.result.hooks.map((hook) => hook.text) ?? [] });
    await completeRun(supabase, workspace.id, runId, "follow_ups", { steps: steps.length }, usage);
    return Response.json({ steps });
  } catch (error) {
    const known = error instanceof AiError || error instanceof StoreError;
    const message = known ? error.message : "Writing the emails failed. Try again.";
    if (!known) console.error("[follow-ups/write]", error);
    if (runId) await failRun(supabase, workspace.id, runId, "follow_ups", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
