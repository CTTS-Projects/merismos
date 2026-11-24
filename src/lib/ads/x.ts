import { oauth1Header, type OAuth1Credentials } from "./oauth1.ts";
import { fillDays } from "./audit.ts";
import type { Campaign, DailyPoint } from "./types.ts";

/**
 * X Ads API v12 with OAuth 1.0a. The app's API Key and Secret (the OAuth 1.0a
 * "consumer" pair, not the OAuth 2.0 client ID) sign every request; after the
 * person connects, their own token and token secret sign it too. X tokens
 * don't expire unless the person revokes them.
 */

const VERSION = "12";
const ADS_API = `https://ads-api.x.com/${VERSION}`;
const OAUTH = "https://api.x.com/oauth";

export class XAdsError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function xApp(): { consumerKey: string; consumerSecret: string } | null {
  const consumerKey = process.env.X_ADS_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.X_ADS_CONSUMER_SECRET?.trim();
  return consumerKey && consumerSecret ? { consumerKey, consumerSecret } : null;
}

/** An OAuth 2.0 Client ID decodes to "…:1:ci"; the Ads API needs the OAuth 1.0a API Key instead. */
export function looksLikeOAuth2ClientId(value: string): boolean {
  try {
    return /:1:ci$/.test(Buffer.from(value, "base64").toString("utf8"));
  } catch {
    return false;
  }
}

function requireApp(): { consumerKey: string; consumerSecret: string } {
  const app = xApp();
  if (!app) throw new XAdsError("X isn't set up: add X_ADS_CONSUMER_KEY and X_ADS_CONSUMER_SECRET.");
  if (looksLikeOAuth2ClientId(app.consumerKey)) {
    throw new XAdsError("X_ADS_CONSUMER_KEY holds the OAuth 2.0 Client ID. Use the API Key and Secret from Keys and tokens → Consumer Keys instead.");
  }
  return app;
}

/* Sign-in (three steps: request token → X's page → access token) ----------- */

async function oauthStep(path: string, credentials: OAuth1Credentials, oauthExtra: Record<string, string>): Promise<URLSearchParams> {
  const url = `${OAUTH}/${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { Authorization: oauth1Header("POST", url, credentials, {}, oauthExtra) },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new XAdsError("Couldn't reach X. Try again in a minute.");
  }
  const text = await response.text();
  if (!response.ok) {
    if (/Callback URL not approved/i.test(text) || /"code":\s*415/.test(text)) {
      throw new XAdsError("X doesn't recognise this return address. In the X developer console, add it under User authentication settings → Callback URI.");
    }
    if (/"code":\s*32/.test(text)) throw new XAdsError("X didn't accept the app keys. Check X_ADS_CONSUMER_KEY and X_ADS_CONSUMER_SECRET are the API Key and Secret.");
    throw new XAdsError(`X didn't accept the sign-in (${response.status}).`);
  }
  return new URLSearchParams(text);
}

/** Step 1: a short-lived request token, and the X page to send the person to. */
export async function startXSignIn(callbackUrl: string): Promise<{ token: string; secret: string; authorizeUrl: string }> {
  const app = requireApp();
  const result = await oauthStep("request_token", app, { oauth_callback: callbackUrl });
  const token = result.get("oauth_token");
  const secret = result.get("oauth_token_secret");
  if (!token || !secret || result.get("oauth_callback_confirmed") !== "true") throw new XAdsError("X didn't start the sign-in. Try again.");
  return { token, secret, authorizeUrl: `${OAUTH}/authorize?oauth_token=${encodeURIComponent(token)}` };
}

export type XTokens = { token: string; secret: string; userId: string; screenName: string };

/** Step 3: swaps the request token and verifier for the person's lasting token. */
export async function finishXSignIn(requestToken: string, requestSecret: string, verifier: string): Promise<XTokens> {
  const app = requireApp();
  const result = await oauthStep("access_token", { ...app, token: requestToken, tokenSecret: requestSecret }, { oauth_verifier: verifier });
  const token = result.get("oauth_token");
  const secret = result.get("oauth_token_secret");
  if (!token || !secret) throw new XAdsError("X didn't finish the sign-in. Try again.");
  return { token, secret, userId: result.get("user_id") ?? "", screenName: result.get("screen_name") ?? "" };
}

/* Calls -------------------------------------------------------------------- */

export type XUserToken = { token: string; secret: string };

type XFailure = { errors?: { code?: string; message?: string }[] };

/** Turns X's error into one plain sentence. Exported for tests. */
export function describeXError(status: number, body: XFailure): XAdsError {
  const first = body.errors?.[0];
  const code = first?.code ?? "";
  if (status === 401 || code === "UNAUTHORIZED_ACCESS") return new XAdsError("Your X connection has stopped working. Reconnect X.", true);
  if (code === "UNAUTHORIZED_CLIENT_APPLICATION") return new XAdsError("X hasn't approved Merismos for the Ads API yet. Apply with the Ads API access form (docs/07, X step 6).");
  if (code === "READONLY_CLIENT_APPLICATION") return new XAdsError("The X app is read-only. Set its permissions to Read and write, then reconnect X.");
  if (code === "ACCOUNT_NOT_FOUND" || code === "ACTION_NOT_ALLOWED") {
    return new XAdsError("This X login can't manage that ads account. It needs the Account administrator or Ad manager role in ads.x.com.");
  }
  if (status === 429 || code === "TOO_MANY_REQUESTS") return new XAdsError("X's rate limit was reached. Try again in a few minutes.");
  return new XAdsError(`X returned an error: ${(first?.message ?? `HTTP ${status}`).slice(0, 200)}`);
}

async function call<T>(user: XUserToken, method: "GET" | "PUT", path: string, params: Record<string, string> = {}): Promise<T> {
  const app = requireApp();
  const url = `${ADS_API}/${path}`;
  const query = new URLSearchParams(params).toString();
  let response: Response;
  try {
    response = await fetch(query ? `${url}?${query}` : url, {
      method,
      headers: { Authorization: oauth1Header(method, url, { ...app, token: user.token, tokenSecret: user.secret }, params) },
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new XAdsError("Couldn't reach X. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as T & XFailure;
  if (!response.ok || (data as XFailure).errors?.length) throw describeXError(response.status, data);
  return data;
}

export type XAdAccount = { id: string; name: string; currency: string; active: boolean };

/** The ads accounts this X login can open, with each one's currency. */
export async function listXAccounts(user: XUserToken): Promise<XAdAccount[]> {
  const { data = [] } = await call<{ data?: { id: string; name?: string; approval_status?: string; deleted?: boolean }[] }>(user, "GET", "accounts", { count: "200" });
  const accounts = data.filter((account) => !account.deleted).slice(0, 25);
  return Promise.all(
    accounts.map(async (account) => {
      // An account's currency lives on its funding instrument (its payment method).
      const funding = await call<{ data?: { currency?: string; entity_status?: string }[] }>(user, "GET", `accounts/${account.id}/funding_instruments`).catch(() => ({ data: [] }));
      const currency = funding.data?.find((item) => item.entity_status === "ACTIVE")?.currency ?? funding.data?.[0]?.currency ?? "USD";
      return { id: account.id, name: account.name || `X ads ${account.id}`, currency, active: account.approval_status !== "REJECTED" };
    }),
  );
}

/* Campaigns ---------------------------------------------------------------- */

type CampaignRow = {
  id: string;
  name?: string;
  entity_status?: string;
  effective_status?: string;
  daily_budget_amount_local_micro?: number | null;
  currency?: string;
  deleted?: boolean;
};
type LineItemRow = { campaign_id: string; objective?: string; deleted?: boolean };
type StatsRow = { id: string; id_data?: { metrics?: Record<string, unknown> }[] };

/** Adds up a stats value: a number array, or a conversion object holding one. */
export function sumMetric(value: unknown): number {
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + (typeof item === "number" ? item : 0), 0);
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    if ("metric" in object) return sumMetric(object.metric);
    return sumMetric(object.post_engagement) + sumMetric(object.post_view);
  }
  return typeof value === "number" ? value : 0;
}

/** A stats value as one number per time bucket. */
export function seriesOf(value: unknown): number[] {
  if (Array.isArray(value)) return value.map((item) => (typeof item === "number" ? item : 0));
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    if ("metric" in object) return seriesOf(object.metric);
    const engaged = seriesOf(object.post_engagement);
    const viewed = seriesOf(object.post_view);
    return engaged.map((item, index) => item + (viewed[index] ?? 0));
  }
  return [];
}

/** Hourly account stats from several windows, added up per UTC day. Pure, so it can be tested. */
export function xDailyFromHourly(windows: { start: string; metrics: Record<string, unknown> }[], days: number, today?: string): DailyPoint[] {
  const points: DailyPoint[] = [];
  for (const window of windows) {
    const start = Date.parse(window.start);
    const spend = seriesOf(window.metrics.billed_charge_local_micro);
    const conversions = ["conversion_sign_ups", "conversion_purchases", "conversion_custom"].map((name) => seriesOf(window.metrics[name]));
    spend.forEach((micros, hour) => {
      const date = new Date(start + hour * 60 * 60 * 1000).toISOString().slice(0, 10);
      points.push({ date, spend: micros / 1_000_000, results: conversions.reduce((sum, series) => sum + (series[hour] ?? 0), 0) });
    });
  }
  return fillDays(points, days, today);
}

/** Joins campaigns, their ad groups' objectives and the stats windows. Pure, so it can be tested. */
export function toXCampaigns(rows: CampaignRow[], lineItems: LineItemRow[], stats: StatsRow[]): Campaign[] {
  const totals = new Map<string, { spend: number; impressions: number; clicks: number; conversions: number }>();
  for (const row of stats) {
    const total = totals.get(row.id) ?? { spend: 0, impressions: 0, clicks: 0, conversions: 0 };
    for (const segment of row.id_data ?? []) {
      const metrics = segment.metrics ?? {};
      total.spend += sumMetric(metrics.billed_charge_local_micro) / 1_000_000;
      total.impressions += sumMetric(metrics.impressions);
      total.clicks += sumMetric(metrics.clicks);
      total.conversions += sumMetric(metrics.conversion_sign_ups) + sumMetric(metrics.conversion_purchases) + sumMetric(metrics.conversion_custom);
    }
    totals.set(row.id, total);
  }
  const wantsConversions = new Set(lineItems.filter((item) => !item.deleted && /CONVERSION/i.test(item.objective ?? "")).map((item) => item.campaign_id));
  return rows
    .filter((row) => !row.deleted && row.entity_status !== "DRAFT")
    .map((row) => {
      const total = totals.get(row.id) ?? { spend: 0, impressions: 0, clicks: 0, conversions: 0 };
      const active = row.entity_status === "ACTIVE";
      const effective = row.effective_status ?? row.entity_status ?? "UNKNOWN";
      return {
        id: row.id,
        name: row.name ?? row.id,
        status: active ? "ACTIVE" : row.entity_status === "PAUSED" ? "PAUSED" : row.entity_status ?? "UNKNOWN",
        effectiveStatus: active ? (effective === "RUNNING" || effective === "ACTIVE" ? "ACTIVE" : effective) : row.entity_status ?? "UNKNOWN",
        objective: wantsConversions.has(row.id) ? "CONVERSIONS" : "",
        dailyBudget: row.daily_budget_amount_local_micro ? row.daily_budget_amount_local_micro / 1_000_000 : null,
        spend: Math.round(total.spend * 100) / 100,
        impressions: total.impressions,
        clicks: total.clicks,
        leads: Math.round(total.conversions),
        purchases: 0,
        frequency: 0,
      };
    })
    .sort((a, b) => b.spend - a.spend);
}

/** X's quick stats cover at most 7 days, in whole hours: 30 days is five windows. Exported for tests. */
export function statsWindows(days: number, now = new Date()): { start: string; end: string }[] {
  const hour = 60 * 60 * 1000;
  const end = Math.floor(now.getTime() / hour) * hour;
  const start = end - days * 24 * hour;
  const windows: { start: string; end: string }[] = [];
  for (let from = start; from < end; from += 7 * 24 * hour) {
    const to = Math.min(from + 7 * 24 * hour, end);
    windows.push({ start: new Date(from).toISOString().replace(/\.\d{3}Z$/, "Z"), end: new Date(to).toISOString().replace(/\.\d{3}Z$/, "Z") });
  }
  return windows;
}

export async function xCampaignsWithStats(user: XUserToken, accountId: string, days = 30): Promise<Campaign[]> {
  const [campaigns, lineItems] = await Promise.all([
    call<{ data?: CampaignRow[] }>(user, "GET", `accounts/${accountId}/campaigns`, { count: "1000" }),
    call<{ data?: LineItemRow[] }>(user, "GET", `accounts/${accountId}/line_items`, { count: "1000" }).catch(() => ({ data: [] as LineItemRow[] })),
  ]);
  const rows = (campaigns.data ?? []).filter((row) => !row.deleted);
  const ids = rows.map((row) => row.id);
  const stats: StatsRow[] = [];
  for (const window of statsWindows(days)) {
    for (let index = 0; index < ids.length; index += 20) {
      const params = {
        entity: "CAMPAIGN",
        entity_ids: ids.slice(index, index + 20).join(","),
        start_time: window.start,
        end_time: window.end,
        granularity: "TOTAL",
        placement: "ALL_ON_TWITTER",
        metric_groups: "ENGAGEMENT,BILLING,WEB_CONVERSION",
      };
      const result = await call<{ data?: StatsRow[] }>(user, "GET", `stats/accounts/${accountId}`, params).catch(async (error) => {
        // Accounts without website tracking can refuse the conversion group; read the rest.
        if (error instanceof XAdsError && !error.expired && /conversion|metric/i.test(error.message)) {
          return call<{ data?: StatsRow[] }>(user, "GET", `stats/accounts/${accountId}`, { ...params, metric_groups: "ENGAGEMENT,BILLING" });
        }
        throw error;
      });
      stats.push(...(result.data ?? []));
    }
  }
  return toXCampaigns(rows, lineItems.data ?? [], stats);
}

/** Spend and conversions per day for the whole ads account, from hourly stats. */
export async function xDailyStats(user: XUserToken, accountId: string, days = 30): Promise<DailyPoint[]> {
  const windows: { start: string; metrics: Record<string, unknown> }[] = [];
  for (const window of statsWindows(days)) {
    const params = { entity: "ACCOUNT", entity_ids: accountId, start_time: window.start, end_time: window.end, granularity: "HOUR", placement: "ALL_ON_TWITTER", metric_groups: "BILLING,WEB_CONVERSION" };
    const result = await call<{ data?: StatsRow[] }>(user, "GET", `stats/accounts/${accountId}`, params).catch(async (error) => {
      if (error instanceof XAdsError && !error.expired && /conversion|metric/i.test(error.message)) {
        return call<{ data?: StatsRow[] }>(user, "GET", `stats/accounts/${accountId}`, { ...params, metric_groups: "BILLING" });
      }
      throw error;
    });
    windows.push({ start: window.start, metrics: result.data?.[0]?.id_data?.[0]?.metrics ?? {} });
  }
  return xDailyFromHourly(windows, days);
}

export async function setXCampaignStatus(user: XUserToken, accountId: string, campaignId: string, status: "ACTIVE" | "PAUSED"): Promise<void> {
  await call(user, "PUT", `accounts/${accountId}/campaigns/${campaignId}`, { entity_status: status });
}

export async function setXCampaignBudget(user: XUserToken, accountId: string, campaignId: string, amount: number): Promise<void> {
  // Micros: $5.50 is 5,500,000. Rounded to whole cents.
  await call(user, "PUT", `accounts/${accountId}/campaigns/${campaignId}`, { daily_budget_amount_local_micro: String(Math.round(amount * 100) * 10_000) });
}
