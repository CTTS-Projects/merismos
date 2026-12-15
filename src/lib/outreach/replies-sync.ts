import type { SupabaseClient } from "@supabase/supabase-js";
import type { Usage } from "@/lib/ai";
import { audit } from "@/lib/data/connections";
import { saveSettings, updateCampaign, type StoredCampaign } from "@/lib/data/outreach";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { integrationStatus } from "@/lib/env";
import { blockInInstantly, listReplies } from "./instantly";
import type { OutreachSettings, SortedReply } from "./types";
import { sortReplies } from "./write";

/**
 * Reads one campaign's new replies from Instantly, sorts them, drafts
 * answers, and honours every request to stop at once (do-not-email list and
 * Instantly's block list). Used by the Replies button and by the agent, so
 * both behave the same. Sends nothing else.
 */

export type SyncResult = {
  /** Every reply kept for this campaign, newest first. */
  replies: SortedReply[];
  /** Replies seen for the first time in this read. */
  fresh: SortedReply[];
  /** Addresses newly added to the do-not-email list. */
  stopped: string[];
  costUsd: number;
};

export async function syncReplies(
  supabase: SupabaseClient,
  workspaceId: string,
  campaign: StoredCampaign,
  key: string,
  context: { settings: OutreachSettings; company: string; approvedClaims: string[] },
): Promise<SyncResult> {
  const received = await listReplies(key, campaign.instantlyId!);
  const fresh = received.filter((reply) => !campaign.repliesById[reply.id] && reply.text);
  const sorted: Record<string, SortedReply> = { ...campaign.repliesById };
  const toSort = fresh.filter((reply) => !reply.automatic).slice(0, 40);
  let usage: Usage | null = null;
  let runId: string | null = null;

  for (const reply of fresh.filter((item) => item.automatic)) {
    sorted[reply.id] = { ...reply, kind: "out_of_office", summary: "Automatic reply", draft: null, answered: false };
  }

  let stopped: string[] = [];
  if (toSort.length) {
    if (integrationStatus().ai) {
      runId = await startRun(supabase, workspaceId, "outreach_replies", { campaignId: campaign.id, replies: toSort.length });
      try {
        const result = await sortReplies(toSort, { company: context.company, senderName: context.settings.senderName, approvedClaims: context.approvedClaims, bookingLink: context.settings.bookingLink });
        usage = result.usage;
        const byId = new Map(result.sorted.map((item) => [item.id, item]));
        for (const reply of toSort) {
          const found = byId.get(reply.id);
          sorted[reply.id] = { ...reply, kind: found?.kind ?? "other", summary: found?.summary ?? "", draft: found?.draft ?? null, followUpOn: found?.followUpOn ?? null, answered: false };
        }
      } catch (error) {
        await failRun(supabase, workspaceId, runId, "outreach_replies", error instanceof Error ? error.message : "Sorting failed.").catch(() => {});
        throw error;
      }
    } else {
      for (const reply of toSort) sorted[reply.id] = { ...reply, kind: "other", summary: "", draft: null, answered: false };
    }

    // Anyone who asked to stop is never emailed again, from any campaign.
    const asked = [...new Set(toSort.filter((reply) => sorted[reply.id]?.kind === "stop").map((reply) => reply.from).filter(Boolean))];
    stopped = asked.filter((email) => !context.settings.doNotEmail.includes(email));
    if (stopped.length) {
      await saveSettings(supabase, workspaceId, { doNotEmail: [...context.settings.doNotEmail, ...stopped].slice(0, 5000) });
      context.settings.doNotEmail = [...context.settings.doNotEmail, ...stopped];
      for (const email of stopped) await blockInInstantly(key, email).catch(() => {});
      await audit(supabase, workspaceId, "outreach.stop_requests_honoured", { campaignId: campaign.id, people: stopped.length });
    }
  }

  // Keep the newest 200.
  const kept = Object.fromEntries(Object.values(sorted).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 200).map((reply) => [reply.id, reply]));
  await updateCampaign(supabase, workspaceId, campaign.id, { ...(fresh.length ? { replies: kept } : {}), repliesCheckedAt: new Date().toISOString() });
  campaign.repliesById = kept;
  if (runId && usage) await completeRun(supabase, workspaceId, runId, "outreach_replies", { campaignId: campaign.id, sorted: toSort.length }, usage);

  const replies = Object.values(kept).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return { replies, fresh: fresh.map((reply) => kept[reply.id]).filter((reply): reply is SortedReply => Boolean(reply)), stopped, costUsd: usage?.costUsd ?? 0 };
}

/** Marks one reply answered in the campaign, so nobody answers it twice. */
export async function markAnswered(supabase: SupabaseClient, workspaceId: string, campaign: StoredCampaign, replyId: string): Promise<void> {
  const reply = campaign.repliesById[replyId];
  if (!reply) return;
  campaign.repliesById = { ...campaign.repliesById, [replyId]: { ...reply, answered: true } };
  await updateCampaign(supabase, workspaceId, campaign.id, { replies: campaign.repliesById });
}
