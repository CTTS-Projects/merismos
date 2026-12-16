import type { SupabaseClient } from "@supabase/supabase-js";
import { CryptoKeyError } from "@/lib/crypto";
import { clearProblem, getConnection, markExpired, type Connection } from "@/lib/data/connections";
import { HubSpotError, salesSummary } from "@/lib/sales/hubspot";
import { hubspotTokenFor } from "@/lib/sales/hubspot-auth";
import { auditCampaigns, summarise } from "./audit.ts";
import { googleApp, googleCampaignsWithStats, googleDailyStats, GoogleAdsError, parseAccountId } from "./google.ts";
import { googleAccessToken } from "./google-auth.ts";
import { linkedinApp, linkedinCampaignsWithStats, linkedinDailyStats, LinkedInError } from "./linkedin.ts";
import { campaignsWithStats, metaDailyStats, MetaError, metaApp, spendByPlacement } from "./meta.ts";
import { microsoftApp, MicrosoftAdsError, microsoftCampaignsAndDaily } from "./microsoft.ts";
import { tiktokApp, tiktokCampaignsWithStats, tiktokDailyStats, TikTokError } from "./tiktok.ts";
import { freshAccess } from "./token-refresh.ts";
import { xApp, XAdsError, xCampaignsWithStats, xDailyStats } from "./x.ts";
import type { AdsCheck, Campaign } from "./types.ts";

/** The ad platforms Merismos can connect to today. */
export type LiveAdPlatform = "meta" | "google" | "tiktok" | "x" | "linkedin" | "microsoft";

export const LIVE_PLATFORMS: LiveAdPlatform[] = ["meta", "google", "tiktok", "x", "linkedin", "microsoft"];

export const PLATFORM_NAMES: Record<LiveAdPlatform, { short: string; full: string; counter: string; tab: string; signIn: string }> = {
  meta: { short: "Facebook", full: "Facebook and Instagram", counter: "Facebook", tab: "Facebook & Instagram", signIn: "Facebook" },
  google: { short: "Google Ads", full: "Google", counter: "Google Ads", tab: "Google Ads", signIn: "Google" },
  tiktok: { short: "TikTok", full: "TikTok", counter: "TikTok", tab: "TikTok", signIn: "TikTok" },
  x: { short: "X", full: "X", counter: "X", tab: "X", signIn: "X" },
  linkedin: { short: "LinkedIn", full: "LinkedIn", counter: "LinkedIn", tab: "LinkedIn", signIn: "LinkedIn" },
  microsoft: { short: "Microsoft Ads", full: "Microsoft (Bing)", counter: "Microsoft Ads", tab: "Microsoft Ads", signIn: "Microsoft" },
};

/** Any of the platforms' own errors: each has a plain message and says whether the connection expired. */
export function isPlatformError(error: unknown): error is MetaError | GoogleAdsError | TikTokError | XAdsError | LinkedInError | MicrosoftAdsError {
  return error instanceof MetaError || error instanceof GoogleAdsError || error instanceof TikTokError || error instanceof XAdsError || error instanceof LinkedInError || error instanceof MicrosoftAdsError;
}

/** Everything the Ads screen needs about one platform, in one of a few plain states. */
export type AdsState =
  | { state: "not-set-up" }
  | { state: "needs-migration" }
  | { state: "not-connected" }
  | { state: "choose-account"; connection: Connection }
  | { state: "expired"; connection: Connection; message: string }
  | { state: "error"; connection: Connection; message: string }
  | { state: "ok"; connection: Connection; check: AdsCheck };

/** $30, $55.40, $131.11: whole amounts without cents, otherwise always two digits. */
export function moneyFormatter(currency: string): (amount: number) => string {
  const whole = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 });
  const cents = new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (amount: number) => (Number.isInteger(Math.round(amount * 100) / 100) ? whole : cents).format(amount);
}

export function platformReady(platform: LiveAdPlatform): boolean {
  if (platform === "meta") return metaApp() !== null;
  if (platform === "google") return googleApp() !== null;
  if (platform === "tiktok") return tiktokApp() !== null;
  if (platform === "linkedin") return linkedinApp() !== null;
  if (platform === "microsoft") return microsoftApp() !== null;
  return xApp() !== null;
}

/** The saved token, unpacked: TikTok stores {access, refresh}, X stores {token, secret}. */
function parseStored<T>(token: string, platform: string): T {
  try {
    return JSON.parse(token) as T;
  } catch {
    throw platform === "x" ? new XAdsError("The saved X connection is damaged. Reconnect X.", true) : new TikTokError("The saved TikTok connection is damaged. Reconnect TikTok.", true);
  }
}

type Loaded = { campaigns: Campaign[]; placements?: AdsCheck["placements"]; daily?: AdsCheck["daily"] };

/** The per-day chart is a nice-to-have: a platform that won't give it never breaks the page. */
function optional<T>(work: Promise<T>, label: string): Promise<T | undefined> {
  return work.catch((error) => {
    console.warn(`[ads/check] ${label} unavailable:`, error instanceof Error ? error.message : error);
    return undefined;
  });
}

/** The campaigns (with numbers) of a connected account. */
async function loadCampaigns(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform, connection: Connection, token: string, days: number): Promise<Loaded> {
  const accountId = connection.accountId!;
  if (platform === "meta") {
    const [campaigns, placements, daily] = await Promise.all([
      campaignsWithStats(token, accountId, connection.currency ?? "USD", days),
      // The Facebook / Instagram split is a nice-to-have: never fail the page for it.
      spendByPlacement(token, accountId, days).catch(() => undefined),
      optional(metaDailyStats(token, accountId, days), "meta daily"),
    ]);
    return { campaigns, placements, daily };
  }
  if (platform === "tiktok") {
    const stored = parseStored<{ access: string }>(token, platform);
    const [campaigns, daily] = await Promise.all([tiktokCampaignsWithStats(stored.access, accountId, days), optional(tiktokDailyStats(stored.access, accountId, days), "tiktok daily")]);
    return { campaigns, daily };
  }
  if (platform === "linkedin") {
    const access = await freshAccess(supabase, workspaceId, "linkedin", { token, tokenExpiresAt: connection.tokenExpiresAt });
    const [campaigns, daily] = await Promise.all([linkedinCampaignsWithStats(access, accountId, days), optional(linkedinDailyStats(access, accountId, days), "linkedin daily")]);
    return { campaigns, daily };
  }
  if (platform === "microsoft") {
    const access = await freshAccess(supabase, workspaceId, "microsoft", { token, tokenExpiresAt: connection.tokenExpiresAt });
    // One Microsoft report gives both the campaigns' numbers and the days.
    return microsoftCampaignsAndDaily(access, accountId, days);
  }
  if (platform === "x") {
    const stored = parseStored<{ token: string; secret: string }>(token, platform);
    const campaigns = await xCampaignsWithStats(stored, accountId, days);
    // X's stats come in 7-day pieces, so the daily view waits for the campaign numbers.
    return { campaigns, daily: await optional(xDailyStats(stored, accountId, days), "x daily") };
  }
  const ref = parseAccountId(accountId);
  if (!ref) throw new GoogleAdsError("The saved Google Ads account looks wrong. Pick it again.");
  const access = await googleAccessToken(supabase, workspaceId, { token, tokenExpiresAt: connection.tokenExpiresAt });
  const [campaigns, daily] = await Promise.all([googleCampaignsWithStats(access, ref, days), optional(googleDailyStats(access, ref, days), "google daily")]);
  return { campaigns, daily };
}

export async function adsState(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform, days = 30): Promise<AdsState> {
  if (!platformReady(platform)) return { state: "not-set-up" };
  let found;
  try {
    found = await getConnection(supabase, workspaceId, platform);
  } catch (error) {
    if (error instanceof CryptoKeyError) return { state: "not-connected" };
    throw error;
  }
  if (!found.connection) return found.setupNeeded ? { state: "needs-migration" } : { state: "not-connected" };
  const { connection, token } = found;
  const name = PLATFORM_NAMES[platform].short;
  if (connection.status === "expired") return { state: "expired", connection, message: connection.problem ?? `Your ${name} connection has expired.` };
  if (!connection.accountId) return { state: "choose-account", connection };

  const currency = connection.currency ?? "USD";
  try {
    const { campaigns, placements, daily } = await loadCampaigns(supabase, workspaceId, platform, connection, token, days);
    // It works now, so an earlier problem from the daily check is over.
    if (connection.problem) await clearProblem(supabase, workspaceId, platform);
    let sales: AdsCheck["sales"] = null;
    let salesNote: string | undefined;
    try {
      const hubspot = await hubspotTokenFor(supabase, workspaceId);
      if (hubspot) sales = await salesSummary(hubspot, days);
    } catch (error) {
      salesNote = error instanceof HubSpotError || error instanceof CryptoKeyError ? error.message : "Couldn't read HubSpot.";
      if (!(error instanceof HubSpotError || error instanceof CryptoKeyError)) console.error("[ads/check] hubspot", error);
    }
    return {
      state: "ok",
      connection,
      check: {
        mode: "live",
        platform,
        accountId: connection.accountId,
        accountName: connection.accountName ?? connection.accountId,
        currency,
        days,
        checkedAt: new Date().toISOString(),
        campaigns: campaigns.map(({ budgetResource: _budget, ...campaign }: Campaign & { budgetResource?: string | null }) => campaign),
        summary: summarise(campaigns),
        findings: auditCampaigns(campaigns, moneyFormatter(currency)),
        sales,
        salesNote,
        placements,
        daily,
      },
    };
  } catch (error) {
    if (isPlatformError(error) && error.expired) {
      await markExpired(supabase, workspaceId, platform, error.message);
      return { state: "expired", connection, message: error.message };
    }
    if (isPlatformError(error) || error instanceof CryptoKeyError) return { state: "error", connection, message: error.message };
    throw error;
  }
}

/**
 * Home reads every connected platform on each visit, so keep each answer for
 * a few minutes per server. The Ads page always reads fresh.
 */
const recent = new Map<string, { at: number; state: AdsState }>();
const RECENT_MS = 5 * 60 * 1000;

export async function recentAdsState(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform): Promise<AdsState> {
  const key = `${workspaceId}:${platform}`;
  const hit = recent.get(key);
  if (hit && Date.now() - hit.at < RECENT_MS) return hit.state;
  const state = await adsState(supabase, workspaceId, platform);
  if (state.state === "ok") recent.set(key, { at: Date.now(), state });
  else recent.delete(key);
  return state;
}

/** Forget the kept answer after a change, so Home shows it straight away. */
export function forgetRecentAds(workspaceId: string, platform: LiveAdPlatform) {
  recent.delete(`${workspaceId}:${platform}`);
}

/** Kept for callers that only know about Facebook. */
export function metaAdsState(supabase: SupabaseClient, workspaceId: string, days = 30): Promise<AdsState> {
  return adsState(supabase, workspaceId, "meta", days);
}
