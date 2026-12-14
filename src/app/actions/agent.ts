"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isPlatformError, LIVE_PLATFORMS } from "@/lib/ads/check";
import { applyAdChange } from "@/lib/ads/drivers";
import { RULE_IDS, RULES, type Mode, type RuleId } from "@/lib/agent/rules";
import type { AdChange } from "@/lib/agent/rules";
import { CryptoKeyError } from "@/lib/crypto";
import { AgentStoreError, getTask, saveAgentSettings, updateTask } from "@/lib/data/agent";
import { audit, ConnectionError, markExpired } from "@/lib/data/connections";
import { getCampaign, OutreachStoreError, updateCampaign } from "@/lib/data/outreach";
import { getViewer } from "@/lib/data/viewer";
import { noteExpired, storedKey } from "@/lib/outreach/connection";
import { InstantlyError, pauseCampaign, sendReply } from "@/lib/outreach/instantly";
import { markAnswered } from "@/lib/outreach/replies-sync";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Your answers to the agent: yes (do it), no (dismiss), which rules it may
 * run on its own, and the stop button. Every decision goes in the audit log.
 */

export type AgentResult = { ok: true; message: string } | { ok: false; error: string };

async function liveContext() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  const { data } = await supabase.auth.getClaims();
  return { supabase, workspace: viewer.workspace, workspaceId: viewer.workspace.id, userId: (data?.claims?.sub as string | undefined) ?? null };
}

function describe(error: unknown): string {
  if (error instanceof InstantlyError || error instanceof AgentStoreError || error instanceof OutreachStoreError || error instanceof ConnectionError || error instanceof CryptoKeyError || isPlatformError(error)) return error.message;
  console.error("[actions/agent]", error);
  return "That didn't work. Try again.";
}

const done = (message: string): AgentResult => ({ ok: true, message });

export async function setAgentOn(on: boolean): Promise<AgentResult> {
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in first." };
  try {
    await saveAgentSettings(context.supabase, context.workspaceId, { enabled: Boolean(on) });
    await audit(context.supabase, context.workspaceId, on ? "agent.started" : "agent.stopped", {});
    revalidatePath("/agent");
    return done(on ? "The agent is on. It runs every morning and afternoon." : "The agent is stopped. It won't read, send or change anything until you turn it on.");
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

const ruleSchema = z.object({ id: z.enum(RULE_IDS as [RuleId, ...RuleId[]]), mode: z.enum(["off", "ask", "auto"]) });

export async function setAgentRule(id: RuleId, mode: Mode): Promise<AgentResult> {
  const parsed = ruleSchema.safeParse({ id, mode });
  if (!parsed.success || !RULES[parsed.data.id].modes.includes(parsed.data.mode)) return { ok: false, error: "That setting isn't allowed for this rule." };
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in first." };
  try {
    await saveAgentSettings(context.supabase, context.workspaceId, { rule: parsed.data });
    await audit(context.supabase, context.workspaceId, "agent.rule_changed", parsed.data);
    revalidatePath("/agent");
    return done("Saved.");
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

export async function dismissTask(taskId: string): Promise<AgentResult> {
  const id = z.string().uuid().safeParse(taskId);
  const context = await liveContext();
  if (!id.success || !context) return { ok: false, error: "That task isn't valid." };
  try {
    const task = await getTask(context.supabase, context.workspaceId, id.data);
    if (!task || task.status !== "waiting") return { ok: false, error: "This one was already handled." };
    await updateTask(context.supabase, context.workspaceId, task.id, { status: "dismissed", result: "You said no.", decidedBy: context.userId });
    await audit(context.supabase, context.workspaceId, "agent.task_dismissed", { task: task.id, kind: task.kind, title: task.title });
    revalidatePath("/agent");
    return done("Dismissed. The agent won't bring it up again for a week.");
  } catch (error) {
    return { ok: false, error: describe(error) };
  }
}

type ReplyDetail = { campaignId: string; replyId: string; from: string; mailbox: string; subject: string; draft?: string };

/**
 * Yes to one task: sends the answer (as edited), pauses the campaign, or
 * makes the ad change. Done exactly once.
 */
export async function approveTask(taskId: string, text?: string): Promise<AgentResult> {
  const id = z.string().uuid().safeParse(taskId);
  const context = await liveContext();
  if (!id.success || !context) return { ok: false, error: "That task isn't valid." };
  const { supabase, workspaceId, userId } = context;
  try {
    const task = await getTask(supabase, workspaceId, id.data);
    if (!task || task.status !== "waiting") return { ok: false, error: "This one was already handled." };

    if (task.kind === "answer" || task.kind === "follow_up") {
      const detail = task.detail as ReplyDetail;
      const body = z.string().trim().min(2).max(5000).safeParse(text ?? detail.draft ?? "");
      if (!body.success) return { ok: false, error: "Write the answer first." };
      if (task.dueAt && Date.parse(task.dueAt) > Date.now() + 60_000 && !detail.draft && !text) return { ok: false, error: "This follow-up isn't due yet." };
      const key = await storedKey(supabase, workspaceId, "instantly");
      if (!key) return { ok: false, error: "Connect Instantly again first." };
      await sendReply(key, { id: detail.replyId, mailbox: detail.mailbox, subject: detail.subject }, body.data);
      await updateTask(supabase, workspaceId, task.id, { status: "done", result: "You sent it.", decidedBy: userId, detail: { ...task.detail, draft: body.data } });
      const campaign = await getCampaign(supabase, workspaceId, detail.campaignId);
      if (campaign && task.kind === "answer") await markAnswered(supabase, workspaceId, campaign, detail.replyId);
      await audit(supabase, workspaceId, task.kind === "answer" ? "outreach.reply_sent" : "outreach.follow_up_sent", { campaignId: detail.campaignId, to: detail.from, by: "you" });
      revalidatePath("/agent");
      return done(`Sent to ${detail.from} from ${detail.mailbox}.`);
    }

    if (task.kind === "pause_campaign") {
      const detail = task.detail as { campaignId: string; campaignName: string };
      const campaign = await getCampaign(supabase, workspaceId, detail.campaignId);
      const key = await storedKey(supabase, workspaceId, "instantly");
      if (!campaign?.instantlyId || !key) return { ok: false, error: "Connect Instantly again first." };
      await pauseCampaign(key, campaign.instantlyId);
      await updateCampaign(supabase, workspaceId, campaign.id, { status: "paused" });
      await updateTask(supabase, workspaceId, task.id, { status: "done", result: "You paused it.", decidedBy: userId });
      await audit(supabase, workspaceId, "outreach.campaign_paused", { campaignId: campaign.id, name: campaign.name, by: "you" });
      revalidatePath("/agent");
      revalidatePath("/outreach");
      return done(`"${campaign.name}" is paused. No more emails go out until you resume it.`);
    }

    if (task.kind === "ads_pause" || task.kind === "ads_scale" || task.kind === "ads_resume") {
      const detail = task.detail as { platform: string; campaignId: string; change: AdChange };
      const platform = LIVE_PLATFORMS.find((item) => item === detail.platform);
      if (!platform) return { ok: false, error: "That platform isn't connected." };
      const change = detail.change;
      const fix = change.type === "budget" ? { platform, campaignId: detail.campaignId, action: "budget" as const, dailyBudget: change.to } : { platform, campaignId: detail.campaignId, action: change.type === "pause" ? ("pause" as const) : ("resume" as const) };
      try {
        const result = await applyAdChange(supabase, workspaceId, fix, "you");
        if (!result.ok) return result;
        await updateTask(supabase, workspaceId, task.id, { status: "done", result: result.message, decidedBy: userId });
        revalidatePath("/agent");
        revalidatePath("/ads");
        return done(result.message);
      } catch (error) {
        if (isPlatformError(error) && error.expired) await markExpired(supabase, workspaceId, platform);
        throw error;
      }
    }

    // New ad wording is written on the Ads page; saying yes here just marks it handled.
    await updateTask(supabase, workspaceId, task.id, { status: "done", result: "Marked as handled.", decidedBy: userId });
    revalidatePath("/agent");
    return done("Marked as handled.");
  } catch (error) {
    await noteExpired(supabase, workspaceId, error).catch(() => {});
    return { ok: false, error: describe(error) };
  }
}
