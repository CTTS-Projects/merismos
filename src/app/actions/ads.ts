"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { minorUnit } from "@/lib/ads/audit";
import { forgetRecentAds, isPlatformError, PLATFORM_NAMES, type LiveAdPlatform } from "@/lib/ads/check";
import { googleCampaignsWithStats, GoogleAdsError, parseAccountId, setGoogleCampaignBudget, setGoogleCampaignStatus } from "@/lib/ads/google";
import { googleAccessToken } from "@/lib/ads/google-auth";
import { campaignsWithStats, setCampaignDailyBudget, setCampaignStatus } from "@/lib/ads/meta";
import { setTikTokCampaignBudget, setTikTokCampaignStatus, tiktokCampaignsWithStats } from "@/lib/ads/tiktok";
import type { Campaign } from "@/lib/ads/types";
import { setXCampaignBudget, setXCampaignStatus, xCampaignsWithStats } from "@/lib/ads/x";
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
  if (isPlatformError(error) || error instanceof ConnectionError || error instanceof CryptoKeyError) return error.message;
  console.error("[actions/ads]", error);
  return "That didn't work. Try again.";
}

const PLATFORMS = ["meta", "google", "tiktok", "x"] as const;
const platformSchema = z.enum(PLATFORMS).catch("meta");
// Meta: act_123…  Google: 1234567890 or 1234567890:9876543210 (account:manager).
// TikTok: a long number. X: a short code of letters and digits.
const ACCOUNT_ID = { meta: /^act_\d+$/, google: /^\d{10}(:\d{10})?$/, tiktok: /^\d{5,25}$/, x: /^[a-z0-9]{2,20}$/i } as const;

export async function chooseAdAccount(formData: FormData): Promise<void> {
  const platform = platformSchema.parse(formData.get("platform"));
  const accountId = z.string().regex(ACCOUNT_ID[platform]).safeParse(formData.get("accountId"));
  const context = await liveContext();
  if (!accountId.success || !context) return;
  await chooseAccount(context.supabase, context.workspaceId, platform, accountId.data);
  forgetRecentAds(context.workspaceId, platform);
  await audit(context.supabase, context.workspaceId, `ads.${platform}.account_chosen`, { accountId: accountId.data });
  revalidatePath("/ads");
}

export async function disconnectAds(formData: FormData): Promise<void> {
  const platform = platformSchema.parse(formData.get("platform"));
  const context = await liveContext();
  if (!context) return;
  await removeConnection(context.supabase, context.workspaceId, platform);
  forgetRecentAds(context.workspaceId, platform);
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

const platformField = { platform: z.enum(PLATFORMS).default("meta") };
// Meta, Google and TikTok use numbers; X uses short codes of letters and digits.
const campaignId = z.string().regex(/^[A-Za-z0-9]{1,40}$/);
const fixSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause"), campaignId, ...platformField }),
  z.object({ action: z.literal("resume"), campaignId, ...platformField }),
  z.object({ action: z.literal("budget"), campaignId, dailyBudget: z.number().positive().max(1_000_000), ...platformField }),
]);

type Driver = {
  campaigns: (Campaign & { budgetResource?: string | null })[];
  currency: string;
  setStatus: (campaign: Campaign, pausing: boolean) => Promise<void>;
  setBudget: (campaign: Campaign & { budgetResource?: string | null }, amount: number) => Promise<void>;
  /** Why a campaign without a daily budget can't be changed here. */
  noDailyBudget: string;
};

function stored<T>(token: string): T {
  return JSON.parse(token) as T;
}

/** The connected account's campaigns, and how to change one, for any platform. */
async function connectedDriver(context: NonNullable<Awaited<ReturnType<typeof liveContext>>>, platform: LiveAdPlatform): Promise<Driver | null> {
  const found = await getConnection(context.supabase, context.workspaceId, platform);
  if (!found.connection || !found.connection.accountId) return null;
  const { connection, token } = found;
  const accountId = connection.accountId!;
  const currency = connection.currency ?? "USD";

  if (platform === "meta") {
    return {
      campaigns: await campaignsWithStats(token, accountId, currency),
      currency,
      setStatus: (campaign, pausing) => setCampaignStatus(token, campaign.id, pausing ? "PAUSED" : "ACTIVE"),
      setBudget: (campaign, amount) => setCampaignDailyBudget(token, campaign.id, amount * minorUnit(currency)),
      noDailyBudget: "This campaign's budget is set on its ad sets, so change it in Ads Manager.",
    };
  }
  if (platform === "tiktok") {
    const { access } = stored<{ access: string }>(token);
    return {
      campaigns: await tiktokCampaignsWithStats(access, accountId),
      currency,
      setStatus: (campaign, pausing) => setTikTokCampaignStatus(access, accountId, campaign.id, pausing ? "DISABLE" : "ENABLE"),
      setBudget: (campaign, amount) => setTikTokCampaignBudget(access, accountId, campaign.id, amount),
      noDailyBudget: "This campaign's budget is set on its ad groups or for its whole run, so change it in TikTok Ads Manager.",
    };
  }
  if (platform === "x") {
    const user = stored<{ token: string; secret: string }>(token);
    return {
      campaigns: await xCampaignsWithStats(user, accountId),
      currency,
      setStatus: (campaign, pausing) => setXCampaignStatus(user, accountId, campaign.id, pausing ? "PAUSED" : "ACTIVE"),
      setBudget: (campaign, amount) => setXCampaignBudget(user, accountId, campaign.id, amount),
      noDailyBudget: "This campaign only has a total budget, so change it in X Ads.",
    };
  }
  const ref = parseAccountId(accountId);
  if (!ref) throw new GoogleAdsError("The saved Google Ads account looks wrong. Pick it again.");
  const access = await googleAccessToken(context.supabase, context.workspaceId, { token, tokenExpiresAt: connection.tokenExpiresAt });
  return {
    campaigns: await googleCampaignsWithStats(access, ref),
    currency,
    setStatus: (campaign, pausing) => setGoogleCampaignStatus(access, ref, campaign.id, pausing ? "PAUSED" : "ENABLED"),
    setBudget: async (campaign, amount) => {
      if (!campaign.budgetResource) throw new GoogleAdsError("This campaign's budget can't be changed from here. Change it in Google Ads.");
      await setGoogleCampaignBudget(access, ref, campaign.budgetResource, amount, currency);
    },
    noDailyBudget: "This campaign shares its budget with others, so change it in Google Ads.",
  };
}

/**
 * Applies one change the person approved on screen (any ad platform):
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

  const name = PLATFORM_NAMES[fix.platform].short;
  try {
    const driver = await connectedDriver(context, fix.platform);
    if (!driver) return { ok: false, error: `Connect ${name} first.` };
    const { currency, campaigns } = driver;
    const campaign = campaigns.find((item) => item.id === fix.campaignId);
    if (!campaign) return { ok: false, error: "That campaign isn't in your connected ad account." };

    if (fix.action === "budget") {
      if (!campaign.dailyBudget) return { ok: false, error: driver.noDailyBudget };
      const ratio = fix.dailyBudget / campaign.dailyBudget;
      if (ratio > 1.5 || ratio < 0.5) return { ok: false, error: "For safety, Merismos changes a budget by at most half at a time." };
      await driver.setBudget(campaign, fix.dailyBudget);
      forgetRecentAds(context.workspaceId, fix.platform);
      await audit(context.supabase, context.workspaceId, `ads.${fix.platform}.budget_changed`, { campaignId: campaign.id, campaignName: campaign.name, from: campaign.dailyBudget, to: fix.dailyBudget, currency });
      revalidatePath("/ads");
      return { ok: true, message: `Daily budget for "${campaign.name}" is now ${fix.dailyBudget} ${currency}.` };
    }

    const pausing = fix.action === "pause";
    await driver.setStatus(campaign, pausing);
    forgetRecentAds(context.workspaceId, fix.platform);
    await audit(context.supabase, context.workspaceId, `ads.${fix.platform}.${pausing ? "campaign_paused" : "campaign_resumed"}`, { campaignId: campaign.id, campaignName: campaign.name });
    revalidatePath("/ads");
    return { ok: true, message: pausing ? `"${campaign.name}" is paused. It has stopped spending.` : `"${campaign.name}" is running again.` };
  } catch (error) {
    if (isPlatformError(error) && error.expired) await markExpired(context.supabase, context.workspaceId, fix.platform);
    return { ok: false, error: describe(error) };
  }
}
