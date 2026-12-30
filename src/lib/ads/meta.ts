import { hmacHex } from "@/lib/crypto";
import { metaEndedReason } from "../connect/health-rules.ts";
import { fillDays, metaResults, toCampaigns, type MetaCampaignRow, type MetaInsightRow } from "./audit.ts";
import type { Campaign, DailyPoint } from "./types.ts";
import { metaLoginFailure, metaSettings, metaSetupMessage } from "./meta-config.ts";

/**
 * Meta Marketing API through Facebook Login for Business. Every call sends
 * appsecret_proof, so a leaked token alone can't be used from elsewhere.
 */

const VERSION = "v27.0";
const GRAPH = `https://graph.facebook.com/${VERSION}`;

export class MetaError extends Error {
  constructor(message: string, readonly expired = false) {
    super(message);
  }
}

export function metaApp(): { id: string; secret: string; configId: string } | null {
  const { id, secret, configId, missing } = metaSettings();
  return missing.length === 0 ? { id, secret, configId } : null;
}

export function metaLoginUrl(redirectUri: string, state: string): string {
  const app = metaApp();
  if (!app) throw new MetaError(metaSetupMessage());
  const params = new URLSearchParams({
    client_id: app.id,
    redirect_uri: redirectUri,
    state,
    config_id: app.configId,
    response_type: "code",
    override_default_response_type: "true",
  });
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${params}`;
}

type GraphError = { error?: { message?: string; code?: number; error_subcode?: number; type?: string } };

async function graph<T>(path: string, token: string | null, init: { method?: "GET" | "POST"; params?: Record<string, string> } = {}): Promise<T> {
  const app = metaApp();
  if (!app) throw new MetaError(metaSetupMessage());
  const params = new URLSearchParams(init.params ?? {});
  if (token) {
    params.set("access_token", token);
    params.set("appsecret_proof", hmacHex(app.secret, token));
  }
  const method = init.method ?? "GET";
  const url = `${GRAPH}/${path}${method === "GET" ? `?${params}` : ""}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      ...(method === "POST" ? { body: params, headers: { "Content-Type": "application/x-www-form-urlencoded" } } : {}),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new MetaError("Couldn't reach Facebook. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as T & GraphError;
  if (!response.ok || data.error) {
    const error = data.error;
    if (path === "oauth/access_token") {
      const reason = error?.message ?? (error?.code === 101 ? "invalid app ID" : "");
      throw new MetaError(metaLoginFailure(reason, init.params?.redirect_uri) ?? "Facebook couldn’t exchange the login code. Start again from Ads and complete sign-in in the tab that opens.");
    }
    // 190 = the token expired or was revoked (password change, app removed, 60 days passed).
    if (error?.code === 190 || error?.code === 102) throw new MetaError("Your Facebook connection has expired. Reconnect Facebook to continue.", true);
    if (error?.code === 200 || error?.code === 10) throw new MetaError("Facebook says this account hasn't given Merismos permission for that. Reconnect and tick the ad account.");
    if (error?.code === 17 || error?.code === 4 || error?.code === 80004) throw new MetaError("Facebook's rate limit was reached. Try again in a few minutes.");
    throw new MetaError(`Facebook returned an error: ${(error?.message ?? `HTTP ${response.status}`).slice(0, 200)}`);
  }
  return data;
}

/** Swaps the login code for a token, then for a long-lived one (about 60 days). */
export async function exchangeCode(code: string, redirectUri: string): Promise<{ token: string; expiresAt: string | null }> {
  const app = metaApp();
  if (!app) throw new MetaError(metaSetupMessage());
  const first = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", null, {
    params: { client_id: app.id, client_secret: app.secret, redirect_uri: redirectUri, code },
  });
  let token = first.access_token;
  let expiresIn = first.expires_in;
  try {
    const long = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", null, {
      params: { grant_type: "fb_exchange_token", client_id: app.id, client_secret: app.secret, fb_exchange_token: token },
    });
    token = long.access_token;
    expiresIn = long.expires_in;
  } catch {
    // Some Login for Business tokens are already long-lived; keep the first one.
  }
  return { token, expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000).toISOString() : null };
}

export type MetaTokenInfo = { valid: boolean; endsAt: string | null; scopes: string[]; reason: string | null };

/**
 * Asks Facebook (with the app's own key, not the person's) whether a saved
 * token still works, what it allows and when it runs out. A token stops at
 * whichever comes first: its own expiry or its data-access expiry.
 */
export async function inspectMetaToken(token: string): Promise<MetaTokenInfo> {
  const app = metaApp();
  if (!app) throw new MetaError(metaSetupMessage());
  const { data } = await graph<{ data?: { is_valid?: boolean; expires_at?: number; data_access_expires_at?: number; scopes?: string[]; error?: { subcode?: number } } }>("debug_token", null, {
    params: { input_token: token, access_token: `${app.id}|${app.secret}` },
  });
  const ends = [data?.expires_at, data?.data_access_expires_at].filter((value): value is number => typeof value === "number" && value > 0);
  return {
    valid: Boolean(data?.is_valid),
    endsAt: ends.length ? new Date(Math.min(...ends) * 1000).toISOString() : null,
    scopes: data?.scopes ?? [],
    reason: data?.is_valid ? null : metaEndedReason(data?.error?.subcode),
  };
}

export type MetaAdAccount = { id: string; name: string; currency: string; active: boolean };

export async function listAdAccounts(token: string): Promise<MetaAdAccount[]> {
  const data = await graph<{ data: { id: string; name: string; currency: string; account_status: number }[] }>("me/adaccounts", token, {
    params: { fields: "id,name,currency,account_status", limit: "100" },
  });
  // account_status 1 = active; others are disabled, closed or unsettled.
  return data.data.map((account) => ({ id: account.id, name: account.name, currency: account.currency, active: account.account_status === 1 }));
}

/** Every campaign in the account with its last-N-days numbers. */
export async function campaignsWithStats(token: string, accountId: string, currency: string, days = 30): Promise<Campaign[]> {
  const preset = days <= 7 ? "last_7d" : days <= 14 ? "last_14d" : "last_30d";
  const [campaigns, insights] = await Promise.all([
    graph<{ data: MetaCampaignRow[] }>(`${accountId}/campaigns`, token, {
      params: { fields: "id,name,status,effective_status,objective,daily_budget", limit: "200", effective_status: JSON.stringify(["ACTIVE", "PAUSED"]) },
    }),
    graph<{ data: MetaInsightRow[] }>(`${accountId}/insights`, token, {
      params: { level: "campaign", date_preset: preset, fields: "campaign_id,spend,impressions,clicks,frequency,actions", limit: "200" },
    }),
  ]);
  return toCampaigns(campaigns.data, insights.data, currency);
}

const PLACEMENT_NAMES: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  audience_network: "Audience Network",
  threads: "Threads",
  whatsapp: "WhatsApp",
};

/** Where the money went: Facebook, Instagram and Meta's other apps, biggest first. */
export async function spendByPlacement(token: string, accountId: string, days = 30): Promise<{ name: string; spend: number }[]> {
  const preset = days <= 7 ? "last_7d" : days <= 14 ? "last_14d" : "last_30d";
  const data = await graph<{ data: { publisher_platform?: string; spend?: string }[] }>(`${accountId}/insights`, token, {
    params: { level: "account", date_preset: preset, breakdowns: "publisher_platform", fields: "spend", limit: "20" },
  });
  return data.data
    .map((row) => ({ name: PLACEMENT_NAMES[row.publisher_platform ?? ""] ?? (row.publisher_platform ?? "Other"), spend: Number(row.spend ?? 0) }))
    .filter((row) => row.spend > 0)
    .sort((a, b) => b.spend - a.spend);
}

/** Spend and results per day for the whole account. */
export async function metaDailyStats(token: string, accountId: string, days = 30): Promise<DailyPoint[]> {
  const preset = days <= 7 ? "last_7d" : days <= 14 ? "last_14d" : "last_30d";
  const data = await graph<{ data: { date_start: string; spend?: string; actions?: MetaInsightRow["actions"] }[] }>(`${accountId}/insights`, token, {
    params: { level: "account", date_preset: preset, time_increment: "1", fields: "spend,actions", limit: "100" },
  });
  return fillDays(data.data.map((row) => ({ date: row.date_start, spend: Number(row.spend ?? 0), results: metaResults(row.actions) })), days);
}

export async function setCampaignStatus(token: string, campaignId: string, status: "ACTIVE" | "PAUSED"): Promise<void> {
  await graph(campaignId, token, { method: "POST", params: { status } });
}

/** dailyBudgetMinor is in the currency's smallest unit (cents for most). */
export async function setCampaignDailyBudget(token: string, campaignId: string, dailyBudgetMinor: number): Promise<void> {
  await graph(campaignId, token, { method: "POST", params: { daily_budget: String(Math.round(dailyBudgetMinor)) } });
}
