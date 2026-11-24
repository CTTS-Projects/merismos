import { z } from "zod";
import { AiError, type Usage } from "@/lib/ai";
import { StoreError } from "@/lib/data/analysis-store";
import { audit } from "@/lib/data/connections";
import { getCampaign, getSettings, OutreachStoreError, saveSettings, updateCampaign } from "@/lib/data/outreach";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { noteExpired, storedKey } from "@/lib/outreach/connection";
import { blockInInstantly, InstantlyError, listReplies } from "@/lib/outreach/instantly";
import type { SortedReply } from "@/lib/outreach/types";
import { sortReplies } from "@/lib/outreach/write";
import { routeContext, twinContext } from "@/lib/research/route-context";

export const maxDuration = 120;

const requestSchema = z.object({ campaignId: z.string().uuid() });

/**
 * POST /api/outreach/replies → this campaign's replies, sorted, each worth
 * answering with a suggested answer. Anyone who asks to stop is added to the
 * do-not-email list and Instantly's block list straight away. Sends nothing else.
 */
export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "That campaign isn't valid." }, { status: 400 });
  const context = await routeContext();
  if (context instanceof Response) return context;
  if (!context.saved) return Response.json({ error: "Sign in to read replies." }, { status: 401 });

  const { supabase } = context;
  const workspaceId = context.workspace.id;
  let runId: string | null = null;
  try {
    const campaign = await getCampaign(supabase, workspaceId, parsed.data.campaignId);
    if (!campaign?.instantlyId || campaign.status === "draft") return Response.json({ error: "This campaign hasn't started yet." }, { status: 409 });
    const key = await storedKey(supabase, workspaceId, "instantly");
    if (!key) return Response.json({ error: "Connect Instantly again to read replies." }, { status: 409 });

    const received = await listReplies(key, campaign.instantlyId);
    const fresh = received.filter((reply) => !campaign.repliesById[reply.id] && reply.text);
    const sorted: Record<string, SortedReply> = { ...campaign.repliesById };
    const toSort = fresh.filter((reply) => !reply.automatic);
    let usage: Usage | null = null;

    for (const reply of fresh.filter((item) => item.automatic)) {
      sorted[reply.id] = { ...reply, kind: "out_of_office", summary: "Automatic reply", draft: null, answered: false };
    }

    if (toSort.length) {
      const [{ settings }, twin] = await Promise.all([getSettings(supabase, workspaceId), twinContext(context.workspace)]);
      if (integrationStatus().ai) {
        runId = await startRun(supabase, workspaceId, "outreach_replies", { campaignId: campaign.id, replies: toSort.length });
        const result = await sortReplies(toSort.slice(0, 40), { company: twin.company, senderName: settings.senderName, approvedClaims: twin.approvedClaims, bookingLink: settings.bookingLink });
        usage = result.usage;
        const byId = new Map(result.sorted.map((item) => [item.id, item]));
        for (const reply of toSort.slice(0, 40)) {
          const found = byId.get(reply.id);
          sorted[reply.id] = { ...reply, kind: found?.kind ?? "other", summary: found?.summary ?? "", draft: found?.draft ?? null, answered: false };
        }
      } else {
        for (const reply of toSort) sorted[reply.id] = { ...reply, kind: "other", summary: "", draft: null, answered: false };
      }

      // Anyone who asked to stop is never emailed again, from any campaign.
      const stop = [...new Set(toSort.filter((reply) => sorted[reply.id]?.kind === "stop").map((reply) => reply.from).filter(Boolean))];
      const added = stop.filter((email) => !settings.doNotEmail.includes(email));
      if (added.length) {
        await saveSettings(supabase, workspaceId, { doNotEmail: [...settings.doNotEmail, ...added].slice(0, 5000) });
        for (const email of added) await blockInInstantly(key, email).catch(() => {});
        await audit(supabase, workspaceId, "outreach.stop_requests_honoured", { campaignId: campaign.id, people: added.length });
      }
    }

    // Keep the newest 200.
    const kept = Object.fromEntries(Object.values(sorted).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 200).map((reply) => [reply.id, reply]));
    if (fresh.length) await updateCampaign(supabase, workspaceId, campaign.id, { replies: kept });
    if (runId && usage) await completeRun(supabase, workspaceId, runId, "outreach_replies", { campaignId: campaign.id, sorted: toSort.length }, usage);

    const replies = Object.values(kept);
    const stopped = replies.filter((reply) => reply.kind === "stop").length;
    return Response.json({ replies, added: fresh.length, stopped, costUsd: usage?.costUsd ?? 0 });
  } catch (error) {
    await noteExpired(supabase, workspaceId, error).catch(() => {});
    const known = error instanceof InstantlyError || error instanceof AiError || error instanceof StoreError || error instanceof OutreachStoreError;
    const message = known ? (error as Error).message : "Reading replies failed. Try again.";
    if (!known) console.error("[outreach/replies]", error);
    if (runId) await failRun(supabase, workspaceId, runId, "outreach_replies", message).catch(() => {});
    return Response.json({ error: message }, { status: 502 });
  }
}
