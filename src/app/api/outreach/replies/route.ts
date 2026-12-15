import { z } from "zod";
import { AiError } from "@/lib/ai";
import { actOnNewReplies, withTurn } from "@/lib/agent/run";
import { AgentStoreError } from "@/lib/data/agent";
import { StoreError } from "@/lib/data/analysis-store";
import { getCampaign, getSettings, OutreachStoreError } from "@/lib/data/outreach";
import { noteExpired, storedKey } from "@/lib/outreach/connection";
import { InstantlyError } from "@/lib/outreach/instantly";
import { syncReplies } from "@/lib/outreach/replies-sync";
import { routeContext, twinContext } from "@/lib/research/route-context";

export const maxDuration = 120;

const requestSchema = z.object({ campaignId: z.string().uuid() });

/**
 * POST /api/outreach/replies → this campaign's replies, sorted, each worth
 * answering with a suggested answer. Anyone who asks to stop is added to the
 * do-not-email list and Instantly's block list straight away. New replies
 * then go through the agent's rules, exactly as when the agent reads them.
 */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "That campaign isn't valid." }, { status: 400 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in to read replies." }, { status: 401 });

  const { supabase, workspace } = context;
  try {
    const campaign = await getCampaign(supabase, workspace.id, parsed.data.campaignId);
    if (!campaign?.instantlyId || campaign.status === "draft") return Response.json({ error: "This campaign hasn't started yet." }, { status: 409 });
    const key = await storedKey(supabase, workspace.id, "instantly");
    if (!key) return Response.json({ error: "Connect Instantly again to read replies." }, { status: 409 });

    const outcome = await withTurn(supabase, workspace.id, async () => {
      const [{ settings }, twin] = await Promise.all([getSettings(supabase, workspace.id), twinContext(workspace, supabase)]);
      const synced = await syncReplies(supabase, workspace.id, campaign, key, { settings, company: twin.company, approvedClaims: twin.approvedClaims });
      const agent = await actOnNewReplies(supabase, workspace, campaign, synced.fresh, key);
      return { synced, agent };
    });
    if (outcome === "busy") return Response.json({ error: "The agent is reading replies right now. Try again in a minute." }, { status: 409 });

    const { synced, agent } = outcome;
    return Response.json({
      replies: Object.values(campaign.repliesById).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
      added: synced.fresh.length,
      stopped: synced.stopped.length,
      agent: agent ? { done: agent.done, asked: agent.asked.length } : null,
      costUsd: synced.costUsd,
    });
  } catch (error) {
    await noteExpired(supabase, workspace.id, error).catch(() => {});
    const known = error instanceof InstantlyError || error instanceof AiError || error instanceof StoreError || error instanceof OutreachStoreError || error instanceof AgentStoreError;
    const message = known ? (error as Error).message : "Reading replies failed. Try again.";
    if (!known) console.error("[outreach/replies]", error);
    return Response.json({ error: message }, { status: 502 });
  }
}
