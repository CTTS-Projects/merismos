"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { minorUnit } from "@/lib/ads/audit";
import { campaignsWithStats, MetaError, setCampaignDailyBudget, setCampaignStatus } from "@/lib/ads/meta";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, chooseAccount, ConnectionError, getConnection, markExpired, removeConnection } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdActionResult = { ok: true; message: string } | { ok: false; error: string };

async function liveContext() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspaceId: viewer.workspace.id };
}

function describe(error: unknown): string {
  if (error instanceof MetaError || error instanceof ConnectionError || error instanceof CryptoKeyError) return error.message;
  console.error("[actions/ads]", error);
  return "That didn't work. Try again.";
}

export async function chooseAdAccount(formData: FormData): Promise<void> {
  const accountId = z.string().regex(/^act_\d+$/).safeParse(formData.get("accountId"));
  const context = await liveContext();
  if (!accountId.success || !context) return;
  await chooseAccount(context.supabase, context.workspaceId, "meta", accountId.data);
  await audit(context.supabase, context.workspaceId, "ads.meta.account_chosen", { accountId: accountId.data });
  revalidatePath("/ads");
}

export async function disconnectAds(): Promise<void> {
  const context = await liveContext();
  if (!context) return;
  await removeConnection(context.supabase, context.workspaceId, "meta");
  await audit(context.supabase, context.workspaceId, "ads.meta.disconnected", {});
  revalidatePath("/ads");
}

/** Forgets this workspace's HubSpot connection. HubSpot itself is untouched. */
export async function disconnectHubspot(): Promise<void> {
  const context = await liveContext();
  if (!context) return;
  await removeConnection(context.supabase, context.workspaceId, "hubspot");
  await audit(context.supabase, context.workspaceId, "sales.hubspot.disconnected", {});
  revalidatePath("/ads");
}

const fixSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause"), campaignId: z.string().regex(/^\d+$/) }),
  z.object({ action: z.literal("resume"), campaignId: z.string().regex(/^\d+$/) }),
  z.object({ action: z.literal("budget"), campaignId: z.string().regex(/^\d+$/), dailyBudget: z.number().positive().max(1_000_000) }),
]);

/**
 * Applies one change the person approved on screen: pause, resume or a new
 * daily budget. Checks the campaign belongs to the connected account, caps a
 * budget change at half up or down, and records it in the audit log.
 */
export async function applyAdFix(input: z.input<typeof fixSchema>): Promise<AdActionResult> {
  const parsed = fixSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const fix = parsed.data;
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in to make changes." };

  try {
    const found = await getConnection(context.supabase, context.workspaceId, "meta");
    if (!found.connection || !found.connection.accountId) return { ok: false, error: "Connect Facebook first." };
    const { connection, token } = found;
    const currency = connection.currency ?? "USD";
    const campaigns = await campaignsWithStats(token, connection.accountId!, currency);
    const campaign = campaigns.find((item) => item.id === fix.campaignId);
    if (!campaign) return { ok: false, error: "That campaign isn't in your connected ad account." };

    if (fix.action === "budget") {
      if (!campaign.dailyBudget) return { ok: false, error: "This campaign's budget is set on its ad sets, so change it in Ads Manager." };
      const ratio = fix.dailyBudget / campaign.dailyBudget;
      if (ratio > 1.5 || ratio < 0.5) return { ok: false, error: "For safety, Merismos changes a budget by at most half at a time." };
      await setCampaignDailyBudget(token, campaign.id, fix.dailyBudget * minorUnit(currency));
      await audit(context.supabase, context.workspaceId, "ads.meta.budget_changed", { campaignId: campaign.id, campaignName: campaign.name, from: campaign.dailyBudget, to: fix.dailyBudget, currency });
      revalidatePath("/ads");
      return { ok: true, message: `Daily budget for "${campaign.name}" is now ${fix.dailyBudget} ${currency}.` };
    }

    const status = fix.action === "pause" ? "PAUSED" : "ACTIVE";
    await setCampaignStatus(token, campaign.id, status);
    await audit(context.supabase, context.workspaceId, fix.action === "pause" ? "ads.meta.campaign_paused" : "ads.meta.campaign_resumed", { campaignId: campaign.id, campaignName: campaign.name });
    revalidatePath("/ads");
    return { ok: true, message: fix.action === "pause" ? `"${campaign.name}" is paused. It has stopped spending.` : `"${campaign.name}" is running again.` };
  } catch (error) {
    if (error instanceof MetaError && error.expired) await markExpired(context.supabase, context.workspaceId, "meta");
    return { ok: false, error: describe(error) };
  }
}
