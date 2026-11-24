import type { SupabaseClient } from "@supabase/supabase-js";
import { CryptoKeyError } from "@/lib/crypto";
import { getConnection, markExpired, type Connection } from "@/lib/data/connections";
import { HubSpotError, salesSummary } from "@/lib/sales/hubspot";
import { hubspotTokenFor } from "@/lib/sales/hubspot-auth";
import { auditCampaigns, summarise } from "./audit.ts";
import { googleApp, googleCampaignsWithStats, GoogleAdsError, parseAccountId } from "./google.ts";
import { googleAccessToken } from "./google-auth.ts";
import { campaignsWithStats, MetaError, metaApp, spendByPlacement } from "./meta.ts";
import { tiktokApp, tiktokCampaignsWithStats, TikTokError } from "./tiktok.ts";
import { xApp, XAdsError, xCampaignsWithStats } from "./x.ts";
import type { AdsCheck, Campaign } from "./types.ts";

/** The ad platforms Merismos can connect to today. */
export type LiveAdPlatform = "meta" | "google" | "tiktok" | "x";

export const LIVE_PLATFORMS: LiveAdPlatform[] = ["meta", "google", "tiktok", "x"];

export const PLATFORM_NAMES: Record<LiveAdPlatform, { short: string; full: string; counter: string; tab: string; signIn: string }> = {
  meta: { short: "Facebook", full: "Facebook and Instagram", counter: "Facebook", tab: "Facebook & Instagram", signIn: "Facebook" },
  google: { short: "Google Ads", full: "Google", counter: "Google Ads", tab: "Google Ads", signIn: "Google" },
  tiktok: { short: "TikTok", full: "TikTok", counter: "TikTok", tab: "TikTok", signIn: "TikTok" },
  x: { short: "X", full: "X", counter: "X", tab: "X", signIn: "X" },
};

/** Any of the platforms' own errors: each has a plain message and says whether the connection expired. */
export function isPlatformError(error: unknown): error is MetaError | GoogleAdsError | TikTokError | XAdsError {
  return error instanceof MetaError || error instanceof GoogleAdsError || error instanceof TikTokError || error instanceof XAdsError;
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

export function moneyFormatter(currency: string): (amount: number) => string {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2, minimumFractionDigits: 0 });
  return (amount: number) => format.format(amount);
}

export function platformReady(platform: LiveAdPlatform): boolean {
  if (platform === "meta") return metaApp() !== null;
  if (platform === "google") return googleApp() !== null;
  if (platform === "tiktok") return tiktokApp() !== null;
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

type Loaded = { campaigns: Campaign[]; placements?: AdsCheck["placements"] };

/** The campaigns (with numbers) of a connected account. */
async function loadCampaigns(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform, connection: Connection, token: string, days: number): Promise<Loaded> {
  const accountId = connection.accountId!;
  if (platform === "meta") {
    const [campaigns, placements] = await Promise.all([
      campaignsWithStats(token, accountId, connection.currency ?? "USD", days),
      // The Facebook / Instagram split is a nice-to-have: never fail the page for it.
      spendByPlacement(token, accountId, days).catch(() => undefined),
    ]);
    return { campaigns, placements };
  }
  if (platform === "tiktok") {
    const stored = parseStored<{ access: string }>(token, platform);
    return { campaigns: await tiktokCampaignsWithStats(stored.access, accountId, days) };
  }
  if (platform === "x") {
    const stored = parseStored<{ token: string; secret: string }>(token, platform);
    return { campaigns: await xCampaignsWithStats(stored, accountId, days) };
  }
  const ref = parseAccountId(accountId);
  if (!ref) throw new GoogleAdsError("The saved Google Ads account looks wrong. Pick it again.");
  const access = await googleAccessToken(supabase, workspaceId, { token, tokenExpiresAt: connection.tokenExpiresAt });
  return { campaigns: await googleCampaignsWithStats(access, ref, days) };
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
  if (connection.status === "expired") return { state: "expired", connection, message: `Your ${name} connection has expired.` };
  if (!connection.accountId) return { state: "choose-account", connection };

  const currency = connection.currency ?? "USD";
  try {
    const { campaigns, placements } = await loadCampaigns(supabase, workspaceId, platform, connection, token, days);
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
      },
    };
  } catch (error) {
    if (isPlatformError(error) && error.expired) {
      await markExpired(supabase, workspaceId, platform);
      return { state: "expired", connection, message: error.message };
    }
    if (isPlatformError(error) || error instanceof CryptoKeyError) return { state: "error", connection, message: error.message };
    throw error;
  }
}

/** Kept for callers that only know about Facebook. */
export function metaAdsState(supabase: SupabaseClient, workspaceId: string, days = 30): Promise<AdsState> {
  return adsState(supabase, workspaceId, "meta", days);
}
