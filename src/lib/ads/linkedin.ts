import { fillDays } from "./audit.ts";
import type { Campaign, DailyPoint } from "./types.ts";

/**
 * LinkedIn Marketing API (versioned REST, Rest.li 2.0). The person signs in
 * with LinkedIn and allows ads access; tokens last 60 days. The app comes
 * from linkedin.com/developers with the Advertising API product approved.
 */

const API = "https://api.linkedin.com/rest";
const AUTHORIZE_URL = "https://www.linkedin.com/oauth/v2/authorization";
const TOKEN_URL = "https://www.linkedin.com/oauth/v2/accessToken";
export const LINKEDIN_SCOPES = "r_ads r_ads_reporting rw_ads";
/** LinkedIn versions last at least a year; set LINKEDIN_API_VERSION (YYYYMM) to move to a newer one. */
const version = () => (/^\d{6}$/.test(process.env.LINKEDIN_API_VERSION?.trim() ?? "") ? process.env.LINKEDIN_API_VERSION!.trim() : "202611");

export class LinkedInError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function linkedinApp(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function requireApp() {
  const app = linkedinApp();
  if (!app) throw new LinkedInError("LinkedIn isn't set up: add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET.");
  return app;
}

export function linkedinLoginUrl(redirectUri: string, state: string): string {
  const app = requireApp();
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", LINKEDIN_SCOPES);
  return url.toString();
}

/** LinkedIn's errors as one plain sentence. Pure, so tested. */
export function describeLinkedInError(status: number, body: { message?: string; code?: string; serviceErrorCode?: number } | null): LinkedInError {
  const text = (body?.message ?? "").slice(0, 200);
  if (status === 401) return new LinkedInError("Your LinkedIn connection has expired or was removed. Reconnect LinkedIn.", true);
  if (status === 429) return new LinkedInError("LinkedIn's rate limit was reached. Try again in a few minutes.");
  if (status === 403) return new LinkedInError("LinkedIn says this login can't do that on this ad account. It needs the Campaign Manager or Account Manager role, and the app needs the Advertising API.");
  if (status === 426) return new LinkedInError("LinkedIn retired the API version Merismos uses. Set LINKEDIN_API_VERSION to a newer one (YYYYMM).");
  if (status >= 500) return new LinkedInError("LinkedIn is having trouble right now. Try again in a few minutes.");
  return new LinkedInError(`LinkedIn returned an error: ${text || body?.code || `status ${status}`}`);
}

async function call<T>(path: string, token: string, init: { method?: "GET" | "POST"; body?: object; partialUpdate?: boolean } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Linkedin-Version": version(),
        "X-Restli-Protocol-Version": "2.0.0",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.partialUpdate ? { "X-RestLi-Method": "PARTIAL_UPDATE" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new LinkedInError("Couldn't reach LinkedIn. Try again in a minute.");
  }
  if (response.status === 204) return {} as T;
  const data = (await response.json().catch(() => null)) as (T & { message?: string; code?: string; serviceErrorCode?: number }) | null;
  if (!response.ok) throw describeLinkedInError(response.status, data);
  return (data ?? {}) as T;
}

/* Sign-in ------------------------------------------------------------------ */

export type LinkedInTokens = { access: string; refresh: string | null; expiresAt: string };

async function tokenRequest(fields: Record<string, string>): Promise<LinkedInTokens> {
  const app = requireApp();
  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...fields, client_id: app.clientId, client_secret: app.clientSecret }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new LinkedInError("Couldn't reach LinkedIn. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; refresh_token?: string; error?: string; error_description?: string };
  if (!response.ok || !data.access_token) {
    if (fields.grant_type === "refresh_token") throw new LinkedInError("Your LinkedIn connection has expired. Reconnect LinkedIn.", true);
    throw new LinkedInError(`LinkedIn didn't accept the sign-in${data.error_description ? `: ${data.error_description.slice(0, 160)}` : ""}. Press Connect again.`);
  }
  return {
    access: data.access_token,
    // Only some partners get refresh tokens; without one, LinkedIn asks again after 60 days.
    refresh: data.refresh_token ?? fields.refresh_token ?? null,
    expiresAt: new Date(Date.now() + (Number(data.expires_in) || 60 * 86_400) * 1000).toISOString(),
  };
}

export const exchangeLinkedInCode = (code: string, redirectUri: string) => tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
export const refreshLinkedInTokens = (refresh: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });

/* Accounts ----------------------------------------------------------------- */

const idFromUrn = (urn: unknown) => (typeof urn === "string" ? urn.split(":").pop() ?? "" : typeof urn === "number" ? String(urn) : "");

export async function listLinkedInAccounts(token: string): Promise<{ id: string; name: string; currency: string; active: boolean }[]> {
  const users = await call<{ elements?: { account?: string; role?: string }[] }>("/adAccountUsers?q=authenticatedUser", token);
  const roles = new Map<string, string>();
  for (const element of users.elements ?? []) {
    const id = idFromUrn(element.account);
    if (/^\d+$/.test(id)) roles.set(id, element.role ?? "");
  }
  const accounts = [];
  for (const [id, role] of [...roles].slice(0, 50)) {
    const account = await call<{ id?: number; name?: string; currency?: string; status?: string; test?: boolean }>(`/adAccounts/${id}`, token).catch(() => null);
    accounts.push({
      id,
      name: account?.name || `LinkedIn ${id}`,
      currency: account?.currency ?? "USD",
      // A viewer can read but not change anything, so it can't be the connected account.
      active: (account?.status ?? "ACTIVE") === "ACTIVE" && role !== "VIEWER",
    });
  }
  return accounts;
}

/* Campaigns ---------------------------------------------------------------- */

type CampaignRow = { id?: number | string; name?: string; status?: string; objectiveType?: string; type?: string; dailyBudget?: { amount?: string; currencyCode?: string } };
type AnalyticsRow = { pivotValues?: string[]; costInLocalCurrency?: string | number; impressions?: number; clicks?: number; externalWebsiteConversions?: number; oneClickLeads?: number; dateRange?: { start?: { year: number; month: number; day: number } } };

/** "(start:(year:2026,month:11,day:16),end:(year:2026,month:12,day:15))" for the last `days` days. */
export function linkedinDateRange(days: number, now = new Date()): string {
  const part = (date: Date) => `(year:${date.getUTCFullYear()},month:${date.getUTCMonth() + 1},day:${date.getUTCDate()})`;
  const start = new Date(now.getTime() - (days - 1) * 86_400_000);
  return `(start:${part(start)},end:${part(now)})`;
}

/** Joins LinkedIn's campaigns with their numbers. Pure, so tested. */
export function toLinkedInCampaigns(rows: CampaignRow[], analytics: AnalyticsRow[]): Campaign[] {
  const byId = new Map(analytics.map((row) => [idFromUrn(row.pivotValues?.[0]), row]));
  return rows
    .filter((row) => row.id !== undefined && !["REMOVED", "PENDING_DELETION", "DRAFT"].includes(row.status ?? ""))
    .map((row) => {
      const id = String(row.id);
      const stats = byId.get(id);
      const active = row.status === "ACTIVE";
      return {
        id,
        name: row.name ?? id,
        status: active ? "ACTIVE" : row.status === "PAUSED" ? "PAUSED" : row.status ?? "UNKNOWN",
        effectiveStatus: active ? "ACTIVE" : row.status ?? "UNKNOWN",
        objective: row.objectiveType ?? row.type ?? "",
        dailyBudget: row.dailyBudget?.amount && Number(row.dailyBudget.amount) > 0 ? Number(row.dailyBudget.amount) : null,
        spend: Number(stats?.costInLocalCurrency ?? 0),
        impressions: Number(stats?.impressions ?? 0),
        clicks: Number(stats?.clicks ?? 0),
        leads: Math.round(Number(stats?.oneClickLeads ?? 0) + Number(stats?.externalWebsiteConversions ?? 0)),
        purchases: 0,
        frequency: 0,
      };
    })
    .sort((a, b) => b.spend - a.spend);
}

const FIELDS = "impressions,clicks,costInLocalCurrency,externalWebsiteConversions,oneClickLeads,dateRange,pivotValues";
const accountList = (accountId: string) => `List(urn%3Ali%3AsponsoredAccount%3A${accountId})`;

export async function linkedinCampaignsWithStats(token: string, accountId: string, days = 30): Promise<Campaign[]> {
  if (!/^\d+$/.test(accountId)) throw new LinkedInError("The saved LinkedIn ad account looks wrong. Pick it again.");
  const rows: CampaignRow[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 5; page += 1) {
    const data = await call<{ elements?: CampaignRow[]; metadata?: { nextPageToken?: string | null } }>(
      `/adAccounts/${accountId}/adCampaigns?q=search&search=(status:(values:List(ACTIVE,PAUSED,COMPLETED)))&pageSize=1000${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
      token,
    );
    rows.push(...(data.elements ?? []));
    pageToken = data.metadata?.nextPageToken ?? undefined;
    if (!pageToken) break;
  }
  const analytics = await call<{ elements?: AnalyticsRow[] }>(
    `/adAnalytics?q=analytics&pivot=CAMPAIGN&timeGranularity=ALL&dateRange=${linkedinDateRange(days)}&accounts=${accountList(accountId)}&fields=${FIELDS}`,
    token,
  );
  return toLinkedInCampaigns(rows, analytics.elements ?? []);
}

/** Spend and leads per day for the whole ad account. LinkedIn leaves out days with nothing. */
export async function linkedinDailyStats(token: string, accountId: string, days = 30): Promise<DailyPoint[]> {
  const data = await call<{ elements?: AnalyticsRow[] }>(
    `/adAnalytics?q=analytics&pivot=ACCOUNT&timeGranularity=DAILY&dateRange=${linkedinDateRange(days)}&accounts=${accountList(accountId)}&fields=${FIELDS}`,
    token,
  );
  const pad = (value: number) => String(value).padStart(2, "0");
  return fillDays(
    (data.elements ?? [])
      .filter((row) => row.dateRange?.start)
      .map((row) => {
        const start = row.dateRange!.start!;
        return { date: `${start.year}-${pad(start.month)}-${pad(start.day)}`, spend: Number(row.costInLocalCurrency ?? 0), results: Number(row.oneClickLeads ?? 0) + Number(row.externalWebsiteConversions ?? 0) };
      }),
    days,
  );
}

export async function setLinkedInCampaignStatus(token: string, accountId: string, campaignId: string, status: "ACTIVE" | "PAUSED"): Promise<void> {
  await call(`/adAccounts/${accountId}/adCampaigns/${encodeURIComponent(campaignId)}`, token, { method: "POST", partialUpdate: true, body: { patch: { $set: { status } } } });
}

export async function setLinkedInCampaignBudget(token: string, accountId: string, campaignId: string, amount: number, currency: string): Promise<void> {
  await call(`/adAccounts/${accountId}/adCampaigns/${encodeURIComponent(campaignId)}`, token, {
    method: "POST",
    partialUpdate: true,
    body: { patch: { $set: { dailyBudget: { amount: (Math.round(amount * 100) / 100).toFixed(2), currencyCode: currency } } } },
  });
}
