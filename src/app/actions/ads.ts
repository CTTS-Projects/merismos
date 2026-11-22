"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { minorUnit } from "@/lib/ads/audit";
import type { LiveAdPlatform } from "@/lib/ads/check";
import { googleCampaignsWithStats, GoogleAdsError, parseAccountId, setGoogleCampaignBudget, setGoogleCampaignStatus, type GoogleCampaign } from "@/lib/ads/google";
import { googleAccessToken } from "@/lib/ads/google-auth";
import { campaignsWithStats, MetaError, setCampaignDailyBudget, setCampaignStatus } from "@/lib/ads/meta";
import type { Campaign } from "@/lib/ads/types";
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
  if (error instanceof MetaError || error instanceof GoogleAdsError || error instanceof ConnectionError || error instanceof CryptoKeyError) return error.message;
  console.error("[actions/ads]", error);
  return "That didn't work. Try again.";
}

const platformSchema = z.enum(["meta", "google"]).catch("meta");
// Meta: act_123…  Google: 1234567890 or 1234567890:9876543210 (account:manager).
const ACCOUNT_ID = { meta: /^act_\d+$/, google: /^\d{10}(:\d{10})?$/ } as const;

export async function chooseAdAccount(formData: FormData): Promise<void> {
  const platform = platformSchema.parse(formData.get("platform"));
  const accountId = z.string().regex(ACCOUNT_ID[platform]).safeParse(formData.get("accountId"));
  const context = await liveContext();
  if (!accountId.success || !context) return;
  await chooseAccount(context.supabase, context.workspaceId, platform, accountId.data);
  await audit(context.supabase, context.workspaceId, `ads.${platform}.account_chosen`, { accountId: accountId.data });
  revalidatePath("/ads");
}

export async function disconnectAds(formData: FormData): Promise<void> {
  const platform = platformSchema.parse(formData.get("platform"));
  const context = await liveContext();
  if (!context) return;
  await removeConnection(context.supabase, context.workspaceId, platform);
  await audit(context.supabase, context.workspaceId, `ads.${platform}.disconnected`, {});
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

const platformField = { platform: z.enum(["meta", "google"]).default("meta") };
const fixSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause"), campaignId: z.string().regex(/^\d+$/), ...platformField }),
  z.object({ action: z.literal("resume"), campaignId: z.string().regex(/^\d+$/), ...platformField }),
  z.object({ action: z.literal("budget"), campaignId: z.string().regex(/^\d+$/), dailyBudget: z.number().positive().max(1_000_000), ...platformField }),
]);

/** The connected account's campaigns, plus what's needed to change one. */
async function connectedCampaigns(context: NonNullable<Awaited<ReturnType<typeof liveContext>>>, platform: LiveAdPlatform) {
  const found = await getConnection(context.supabase, context.workspaceId, platform);
  if (!found.connection || !found.connection.accountId) return null;
  const { connection, token } = found;
  const currency = connection.currency ?? "USD";
  if (platform === "meta") {
    const campaigns: (Campaign & { budgetResource?: string | null })[] = await campaignsWithStats(token, connection.accountId!, currency);
    return { platform, token, currency, campaigns, ref: null };
  }
  const ref = parseAccountId(connection.accountId!);
  if (!ref) throw new GoogleAdsError("The saved Google Ads account looks wrong. Pick it again.");
  const access = await googleAccessToken(context.supabase, context.workspaceId, { token, tokenExpiresAt: connection.tokenExpiresAt });
  const campaigns: GoogleCampaign[] = await googleCampaignsWithStats(access, ref);
  return { platform, token: access, currency, campaigns, ref };
}

/**
 * Applies one change the person approved on screen (Facebook or Google):
 * pause, resume or a new daily budget. Checks the campaign belongs to the
 * connected account, caps a budget change at half up or down, and records it
 * in the audit log.
 */
export async function applyAdFix(input: z.input<typeof fixSchema>): Promise<AdActionResult> {
  const parsed = fixSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const fix = parsed.data;
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in to make changes." };

  const name = fix.platform === "meta" ? "Facebook" : "Google Ads";
  try {
    const loaded = await connectedCampaigns(context, fix.platform);
    if (!loaded) return { ok: false, error: `Connect ${name} first.` };
    const { token, currency, campaigns, ref } = loaded;
    const campaign = campaigns.find((item) => item.id === fix.campaignId);
    if (!campaign) return { ok: false, error: "That campaign isn't in your connected ad account." };

    if (fix.action === "budget") {
      if (!campaign.dailyBudget) {
        return { ok: false, error: fix.platform === "meta" ? "This campaign's budget is set on its ad sets, so change it in Ads Manager." : "This campaign shares its budget with others, so change it in Google Ads." };
      }
      const ratio = fix.dailyBudget / campaign.dailyBudget;
      if (ratio > 1.5 || ratio < 0.5) return { ok: false, error: "For safety, Merismos changes a budget by at most half at a time." };
      if (fix.platform === "meta") await setCampaignDailyBudget(token, campaign.id, fix.dailyBudget * minorUnit(currency));
      else {
        if (!campaign.budgetResource || !ref) return { ok: false, error: "This campaign's budget can't be changed from here. Change it in Google Ads." };
        await setGoogleCampaignBudget(token, ref, campaign.budgetResource, fix.dailyBudget, currency);
      }
      await audit(context.supabase, context.workspaceId, `ads.${fix.platform}.budget_changed`, { campaignId: campaign.id, campaignName: campaign.name, from: campaign.dailyBudget, to: fix.dailyBudget, currency });
      revalidatePath("/ads");
      return { ok: true, message: `Daily budget for "${campaign.name}" is now ${fix.dailyBudget} ${currency}.` };
    }

    const pausing = fix.action === "pause";
    if (fix.platform === "meta") await setCampaignStatus(token, campaign.id, pausing ? "PAUSED" : "ACTIVE");
    else await setGoogleCampaignStatus(token, ref!, campaign.id, pausing ? "PAUSED" : "ENABLED");
    await audit(context.supabase, context.workspaceId, `ads.${fix.platform}.${pausing ? "campaign_paused" : "campaign_resumed"}`, { campaignId: campaign.id, campaignName: campaign.name });
    revalidatePath("/ads");
    return { ok: true, message: pausing ? `"${campaign.name}" is paused. It has stopped spending.` : `"${campaign.name}" is running again.` };
  } catch (error) {
    if ((error instanceof MetaError || error instanceof GoogleAdsError) && error.expired) await markExpired(context.supabase, context.workspaceId, fix.platform);
    return { ok: false, error: describe(error) };
  }
}
