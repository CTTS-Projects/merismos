import { fillDays } from "./audit.ts";
import type { Campaign, DailyPoint } from "./types.ts";

/**
 * TikTok API for Business (v1.3). An advertiser connects in TikTok's own
 * window; TikTok returns an auth_code, which becomes an access token that
 * Merismos sends in the Access-Token header. The App ID and Secret come from
 * business-api.tiktok.com/portal → My Apps.
 */

const API = "https://business-api.tiktok.com/open_api/v1.3";
const AUTHORIZE_URL = "https://business-api.tiktok.com/portal/auth";

export class TikTokError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function tiktokApp(): { appId: string; secret: string } | null {
  const appId = process.env.TIKTOK_APP_ID?.trim();
  const secret = process.env.TIKTOK_APP_SECRET?.trim();
  return appId && secret ? { appId, secret } : null;
}

function requireApp() {
  const app = tiktokApp();
  if (!app) throw new TikTokError("TikTok isn't set up: add TIKTOK_APP_ID and TIKTOK_APP_SECRET.");
  // The App ID is a long number; a 40-character code there is usually the Secret or a token.
  if (!/^\d+$/.test(app.appId)) throw new TikTokError("TIKTOK_APP_ID should be the App ID: a long number from My Apps in the TikTok developer portal.");
  return app;
}

export function tiktokLoginUrl(redirectUri: string, state: string): string {
  const app = requireApp();
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("app_id", app.appId);
  url.searchParams.set("state", state);
  url.searchParams.set("redirect_uri", redirectUri);
  return url.toString();
}

type Envelope<T> = { code?: number; message?: string; request_id?: string; data?: T };

/** TikTok answers 200 with a code: 0 is success, anything else is an error. Exported for tests. */
export function describeTikTokError(code: number | undefined, message: string | undefined): TikTokError {
  const text = (message ?? "").slice(0, 200);
  // 40100-ish: too many requests. 4010x: the token is missing, wrong, expired or revoked.
  if (code === 40100 || code === 40016 || /too (many|frequent)/i.test(text)) return new TikTokError("TikTok's rate limit was reached. Try again in a few minutes.");
  if ((code !== undefined && code >= 40101 && code <= 40105) || /access[_ ]token/i.test(text)) {
    return new TikTokError("Your TikTok connection has expired or was removed. Reconnect TikTok.", true);
  }
  if (code === 40001 || (code === 40002 && /permission|scope/i.test(text)) || /no permission|permission denied|scope/i.test(text)) {
    return new TikTokError("TikTok says Merismos doesn't have permission for that. Reconnect and allow Ad Account Management, Ad Management and Reporting.");
  }
  return new TikTokError(`TikTok returned an error: ${text || `code ${code}`}`);
}

async function call<T>(path: string, init: { token?: string; query?: Record<string, unknown>; body?: object } = {}): Promise<T> {
  const url = new URL(`${API}/${path}`);
  for (const [key, value] of Object.entries(init.query ?? {})) {
    if (value === undefined) continue;
    // Lists and objects go as JSON, the way TikTok's documentation shows them.
    url.searchParams.set(key, typeof value === "string" ? value : JSON.stringify(value));
  }
  const headers: Record<string, string> = {};
  if (init.token) headers["Access-Token"] = init.token;
  if (init.body) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.body ? "POST" : "GET",
      headers,
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new TikTokError("Couldn't reach TikTok. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as Envelope<T>;
  if (!response.ok || data.code !== 0) throw describeTikTokError(data.code, data.message ?? `HTTP ${response.status}`);
  return data.data as T;
}

/* Sign-in ------------------------------------------------------------------ */

export type TikTokTokens = { access: string; refresh: string | null; expiresAt: string | null; advertiserIds: string[] };

export async function exchangeTikTokCode(authCode: string): Promise<TikTokTokens> {
  const app = requireApp();
  const data = await call<{ access_token?: string; refresh_token?: string; access_token_expire_in?: number; advertiser_ids?: (string | number)[] }>("oauth2/access_token/", {
    body: { app_id: app.appId, secret: app.secret, auth_code: authCode },
  });
  if (!data?.access_token) throw new TikTokError("TikTok didn't return a connection. Try again.");
  return {
    access: data.access_token,
    // Advertiser tokens normally last until revoked; keep a refresh token if TikTok sends one.
    refresh: data.refresh_token ?? null,
    expiresAt: data.access_token_expire_in ? new Date(Date.now() + data.access_token_expire_in * 1000).toISOString() : null,
    advertiserIds: (data.advertiser_ids ?? []).map(String),
  };
}

export type TikTokAdAccount = { id: string; name: string; currency: string; active: boolean };

/** The ad accounts the person allowed Merismos to manage, with their currency. */
export async function listTikTokAccounts(token: string): Promise<TikTokAdAccount[]> {
  const app = requireApp();
  const granted = await call<{ list?: { advertiser_id: string | number; advertiser_name?: string }[] }>("oauth2/advertiser/get/", {
    token,
    query: { app_id: app.appId, secret: app.secret },
  });
  const list = (granted.list ?? []).map((item) => ({ id: String(item.advertiser_id), name: item.advertiser_name ?? "" }));
  if (list.length === 0) return [];

  const details = new Map<string, { name?: string; currency?: string; status?: string }>();
  // advertiser/info takes up to 100 IDs at a time.
  for (let index = 0; index < list.length; index += 100) {
    const batch = list.slice(index, index + 100).map((item) => item.id);
    const info = await call<{ list?: { advertiser_id: string | number; name?: string; currency?: string; status?: string }[] }>("advertiser/info/", {
      token,
      query: { advertiser_ids: batch, fields: ["advertiser_id", "name", "currency", "status"] },
    }).catch(() => ({ list: [] }));
    for (const row of info.list ?? []) details.set(String(row.advertiser_id), row);
  }

  return list.map((item) => {
    const info = details.get(item.id);
    return {
      id: item.id,
      name: info?.name || item.name || `TikTok ${item.id}`,
      currency: info?.currency ?? "USD",
      // STATUS_ENABLE is a working account; others are pending review, limited or closed.
      active: info?.status ? info.status === "STATUS_ENABLE" : true,
    };
  });
}

/* Campaigns ---------------------------------------------------------------- */

type CampaignRow = {
  campaign_id: string | number;
  campaign_name?: string;
  operation_status?: string;
  secondary_status?: string;
  objective_type?: string;
  budget_mode?: string;
  budget?: number | string;
};
type ReportRow = { dimensions?: { campaign_id?: string | number }; metrics?: Record<string, string | number | undefined> };

/** Joins TikTok's campaigns with their report rows. Pure, so it can be tested. */
export function toTikTokCampaigns(rows: CampaignRow[], report: ReportRow[]): Campaign[] {
  const byId = new Map(report.map((row) => [String(row.dimensions?.campaign_id ?? ""), row.metrics ?? {}]));
  return rows
    .filter((row) => row.operation_status !== "DELETE" && row.secondary_status !== "CAMPAIGN_STATUS_DELETE")
    .map((row) => {
      const id = String(row.campaign_id);
      const stats = byId.get(id) ?? {};
      const enabled = row.operation_status === "ENABLE";
      const secondary = (row.secondary_status ?? "").replace(/^CAMPAIGN_STATUS_/, "");
      return {
        id,
        name: row.campaign_name ?? id,
        status: enabled ? "ACTIVE" : row.operation_status === "DISABLE" ? "PAUSED" : row.operation_status ?? "UNKNOWN",
        effectiveStatus: enabled ? (!secondary || secondary === "ENABLE" ? "ACTIVE" : secondary) : "PAUSED",
        objective: row.objective_type ?? "",
        dailyBudget: row.budget_mode === "BUDGET_MODE_DAY" && Number(row.budget) > 0 ? Number(row.budget) : null,
        spend: Number(stats.spend ?? 0),
        impressions: Number(stats.impressions ?? 0),
        clicks: Number(stats.clicks ?? 0),
        leads: Math.round(Number(stats.conversion ?? 0)),
        purchases: 0,
        frequency: Number(stats.frequency ?? 0),
      };
    })
    .sort((a, b) => b.spend - a.spend);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function tiktokCampaignsWithStats(token: string, advertiserId: string, days = 30): Promise<Campaign[]> {
  const rows: CampaignRow[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const data = await call<{ list?: CampaignRow[]; page_info?: { total_page?: number } }>("campaign/get/", {
      token,
      query: {
        advertiser_id: advertiserId,
        page: String(page),
        page_size: "1000",
        fields: ["campaign_id", "campaign_name", "operation_status", "secondary_status", "objective_type", "budget_mode", "budget"],
      },
    });
    rows.push(...(data.list ?? []));
    if (!data.page_info?.total_page || page >= data.page_info.total_page) break;
  }

  const end = new Date();
  const start = new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const readReport = async (metrics: string[]) => {
    const report: ReportRow[] = [];
    for (let page = 1; page <= 5; page += 1) {
      const data = await call<{ list?: ReportRow[]; page_info?: { total_page?: number } }>("report/integrated/get/", {
        token,
        query: {
          advertiser_id: advertiserId,
          report_type: "BASIC",
          data_level: "AUCTION_CAMPAIGN",
          dimensions: ["campaign_id"],
          metrics,
          start_date: isoDate(start),
          end_date: isoDate(end),
          page: String(page),
          page_size: "1000",
        },
      });
      report.push(...(data.list ?? []));
      if (!data.page_info?.total_page || page >= data.page_info.total_page) break;
    }
    return report;
  };
  let report: ReportRow[];
  try {
    report = await readReport(["spend", "impressions", "clicks", "conversion", "frequency"]);
  } catch (error) {
    // Frequency is a nice-to-have; if TikTok won't report it here, read the rest.
    if (!(error instanceof TikTokError) || error.expired || !/frequency|metric/i.test(error.message)) throw error;
    report = await readReport(["spend", "impressions", "clicks", "conversion"]);
  }
  return toTikTokCampaigns(rows, report);
}

/** Spend and conversions per day for the whole ad account. */
export async function tiktokDailyStats(token: string, advertiserId: string, days = 30): Promise<DailyPoint[]> {
  const end = new Date();
  const start = new Date(end.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  const data = await call<{ list?: { dimensions?: { stat_time_day?: string }; metrics?: Record<string, string | number | undefined> }[] }>("report/integrated/get/", {
    token,
    query: {
      advertiser_id: advertiserId,
      report_type: "BASIC",
      data_level: "AUCTION_ADVERTISER",
      dimensions: ["stat_time_day"],
      metrics: ["spend", "conversion"],
      start_date: isoDate(start),
      end_date: isoDate(end),
      page_size: "100",
    },
  });
  return fillDays((data.list ?? []).map((row) => ({ date: String(row.dimensions?.stat_time_day ?? "").slice(0, 10), spend: Number(row.metrics?.spend ?? 0), results: Number(row.metrics?.conversion ?? 0) })), days);
}

export async function setTikTokCampaignStatus(token: string, advertiserId: string, campaignId: string, status: "ENABLE" | "DISABLE"): Promise<void> {
  await call("campaign/status/update/", { token, body: { advertiser_id: advertiserId, campaign_ids: [campaignId], operation_status: status } });
}

export async function setTikTokCampaignBudget(token: string, advertiserId: string, campaignId: string, budget: number): Promise<void> {
  await call("campaign/update/", { token, body: { advertiser_id: advertiserId, campaign_id: campaignId, budget: Math.round(budget * 100) / 100 } });
}
