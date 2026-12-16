import type { SupabaseClient } from "@supabase/supabase-js";
import { minorUnit } from "@/lib/ads/audit";
import { forgetRecentAds, PLATFORM_NAMES, type LiveAdPlatform } from "@/lib/ads/check";
import { googleCampaignsWithStats, GoogleAdsError, parseAccountId, setGoogleCampaignBudget, setGoogleCampaignStatus } from "@/lib/ads/google";
import { googleAccessToken } from "@/lib/ads/google-auth";
import { campaignsWithStats, setCampaignDailyBudget, setCampaignStatus } from "@/lib/ads/meta";
import { setTikTokCampaignBudget, setTikTokCampaignStatus, tiktokCampaignsWithStats } from "@/lib/ads/tiktok";
import type { Campaign } from "@/lib/ads/types";
import { linkedinCampaignsWithStats, setLinkedInCampaignBudget, setLinkedInCampaignStatus } from "@/lib/ads/linkedin";
import { microsoftCampaignsAndDaily, MicrosoftAdsError, setMicrosoftCampaignBudget, setMicrosoftCampaignStatus } from "@/lib/ads/microsoft";
import { freshAccess } from "@/lib/ads/token-refresh";
import { setXCampaignBudget, setXCampaignStatus, xCampaignsWithStats } from "@/lib/ads/x";
import { audit, getConnection } from "@/lib/data/connections";

/**
 * One way to read and change campaigns on any ad platform, for the Ads page
 * (changes you approve on screen) and the agent (changes its rules allow).
 * Both go through applyAdChange, so the same safety limits always hold.
 */

export type Driver = {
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

/** The connected account's campaigns, and how to change one, or null when nothing is connected. */
export async function connectedDriver(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform): Promise<Driver | null> {
  const found = await getConnection(supabase, workspaceId, platform);
  if (!found.connection || !found.connection.accountId || found.connection.status === "expired") return null;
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
  if (platform === "linkedin") {
    const access = await freshAccess(supabase, workspaceId, "linkedin", { token, tokenExpiresAt: connection.tokenExpiresAt });
    return {
      campaigns: await linkedinCampaignsWithStats(access, accountId),
      currency,
      setStatus: (campaign, pausing) => setLinkedInCampaignStatus(access, accountId, campaign.id, pausing ? "PAUSED" : "ACTIVE"),
      setBudget: (campaign, amount) => setLinkedInCampaignBudget(access, accountId, campaign.id, amount, currency),
      noDailyBudget: "This campaign only has a total budget, so change it in LinkedIn Campaign Manager.",
    };
  }
  if (platform === "microsoft") {
    const access = await freshAccess(supabase, workspaceId, "microsoft", { token, tokenExpiresAt: connection.tokenExpiresAt });
    return {
      campaigns: (await microsoftCampaignsAndDaily(access, accountId)).campaigns,
      currency,
      setStatus: (campaign, pausing) => setMicrosoftCampaignStatus(access, accountId, campaign.id, pausing ? "Paused" : "Active"),
      setBudget: async (campaign, amount) => {
        if (campaign.budgetResource) throw new MicrosoftAdsError("This campaign shares its budget with others, so change it in Microsoft Ads.");
        await setMicrosoftCampaignBudget(access, accountId, campaign.id, amount);
      },
      noDailyBudget: "This campaign shares its budget or has a total budget, so change it in Microsoft Ads.",
    };
  }
  const ref = parseAccountId(accountId);
  if (!ref) throw new GoogleAdsError("The saved Google Ads account looks wrong. Pick it again.");
  const access = await googleAccessToken(supabase, workspaceId, { token, tokenExpiresAt: connection.tokenExpiresAt });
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

export type AdFix = { platform: LiveAdPlatform; campaignId: string } & ({ action: "pause" } | { action: "resume" } | { action: "budget"; dailyBudget: number });

export type AdChangeResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * Pause, resume or a new daily budget for one campaign. Checks the campaign
 * belongs to the connected account, caps a budget change at half up or down,
 * and records it in the audit log with who asked for it.
 */
export async function applyAdChange(supabase: SupabaseClient, workspaceId: string, fix: AdFix, by: "you" | "agent", driver?: Driver | null): Promise<AdChangeResult> {
  const name = PLATFORM_NAMES[fix.platform].short;
  const connected = driver ?? (await connectedDriver(supabase, workspaceId, fix.platform));
  if (!connected) return { ok: false, error: `Connect ${name} first.` };
  const { currency, campaigns } = connected;
  const campaign = campaigns.find((item) => item.id === fix.campaignId);
  if (!campaign) return { ok: false, error: "That campaign isn't in your connected ad account." };

  if (fix.action === "budget") {
    if (!campaign.dailyBudget) return { ok: false, error: connected.noDailyBudget };
    const ratio = fix.dailyBudget / campaign.dailyBudget;
    if (ratio > 1.5 || ratio < 0.5) return { ok: false, error: "For safety, Merismos changes a budget by at most half at a time." };
    await connected.setBudget(campaign, fix.dailyBudget);
    forgetRecentAds(workspaceId, fix.platform);
    await audit(supabase, workspaceId, `ads.${fix.platform}.budget_changed`, { campaignId: campaign.id, campaignName: campaign.name, from: campaign.dailyBudget, to: fix.dailyBudget, currency, by });
    return { ok: true, message: `Daily budget for "${campaign.name}" is now ${fix.dailyBudget} ${currency}.` };
  }

  const pausing = fix.action === "pause";
  await connected.setStatus(campaign, pausing);
  forgetRecentAds(workspaceId, fix.platform);
  await audit(supabase, workspaceId, `ads.${fix.platform}.${pausing ? "campaign_paused" : "campaign_resumed"}`, { campaignId: campaign.id, campaignName: campaign.name, by });
  return { ok: true, message: pausing ? `"${campaign.name}" is paused. It has stopped spending.` : `"${campaign.name}" is running again.` };
}

/** When this campaign's budget was last changed, by anyone, from the audit log. */
export async function lastBudgetChange(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform, campaignId: string): Promise<string | null> {
  const { data } = await supabase
    .from("audit_events")
    .select("created_at")
    .eq("workspace_id", workspaceId)
    .eq("action", `ads.${platform}.budget_changed`)
    .eq("detail->>campaignId", campaignId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.created_at as string | undefined) ?? null;
}
