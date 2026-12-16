import { parseTable } from "../seo/rules.ts";
import { fillDays } from "./audit.ts";
import type { Campaign, DailyPoint } from "./types.ts";
import { firstFileInZip } from "./unzip.ts";

/**
 * Microsoft Advertising API v13 over REST (JSON). The person signs in with
 * Microsoft; every call also carries Merismos's developer token and the
 * customer and account it's about. Reports are made in the background:
 * submit, poll, then download a zipped CSV.
 */

const CUSTOMER_API = "https://clientcenter.api.bingads.microsoft.com/CustomerManagement/v13";
const CAMPAIGN_API = "https://campaign.api.bingads.microsoft.com/CampaignManagement/v13";
const REPORT_API = "https://reporting.api.bingads.microsoft.com/Reporting/v13";
const AUTHORIZE_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const TOKEN_URL = "https://login.microsoftonline.com/common/oauth2/v2.0/token";
export const MICROSOFT_SCOPE = "https://ads.microsoft.com/msads.manage offline_access";
const CAMPAIGN_TYPES = ["Search", "Shopping", "Audience", "PerformanceMax"];

export class MicrosoftAdsError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function microsoftApp(): { clientId: string; clientSecret: string; developerToken: string } | null {
  const clientId = process.env.MICROSOFT_ADS_CLIENT_ID?.trim();
  const clientSecret = process.env.MICROSOFT_ADS_CLIENT_SECRET?.trim();
  const developerToken = process.env.MICROSOFT_ADS_DEVELOPER_TOKEN?.trim();
  return clientId && clientSecret && developerToken ? { clientId, clientSecret, developerToken } : null;
}

function requireApp() {
  const app = microsoftApp();
  if (!app) throw new MicrosoftAdsError("Microsoft Ads isn't set up: add MICROSOFT_ADS_CLIENT_ID, MICROSOFT_ADS_CLIENT_SECRET and MICROSOFT_ADS_DEVELOPER_TOKEN.");
  return app;
}

export function microsoftLoginUrl(redirectUri: string, state: string): string {
  const app = requireApp();
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", MICROSOFT_SCOPE);
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

/** "<customer id>:<account id>", the way the connection stores an account. */
export function parseMicrosoftAccount(value: string): { customerId: string; accountId: string } | null {
  const match = /^(\d{3,20}):(\d{3,20})$/.exec(value);
  return match ? { customerId: match[1], accountId: match[2] } : null;
}

type ApiError = { Code?: number; ErrorCode?: string; Message?: string };

/** Finds Microsoft's error codes wherever the answer puts them. Pure, so tested. */
export function describeMicrosoftError(status: number, body: unknown): MicrosoftAdsError {
  const found: ApiError[] = [];
  const look = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 3) return;
    if (Array.isArray(value)) return value.forEach((item) => look(item, depth + 1));
    const item = value as ApiError & Record<string, unknown>;
    if (typeof item.Code === "number" || typeof item.ErrorCode === "string") found.push(item);
    for (const child of Object.values(item)) if (child && typeof child === "object") look(child, depth + 1);
  };
  look(body, 0);
  const codes = new Set(found.map((item) => item.Code));
  const names = new Set(found.map((item) => item.ErrorCode));
  if (codes.has(109) || names.has("AuthenticationTokenExpired") || codes.has(3101) || status === 401) return new MicrosoftAdsError("Your Microsoft Ads connection has expired. Reconnect Microsoft Ads.", true);
  if (codes.has(105) || names.has("InvalidCredentials")) return new MicrosoftAdsError("Microsoft didn't accept the sign-in or the developer token. Check MICROSOFT_ADS_DEVELOPER_TOKEN, then reconnect Microsoft Ads.");
  if (codes.has(106) || names.has("UserIsNotAuthorized")) return new MicrosoftAdsError("This Microsoft login isn't allowed to do that on this ad account.");
  if (codes.has(117) || names.has("CallRateExceeded") || status === 429) return new MicrosoftAdsError("Microsoft's rate limit was reached. Try again in a minute.");
  if (codes.has(1159) || names.has("CampaignServiceCannotUpdateSharedBudget")) return new MicrosoftAdsError("This campaign shares its budget with others, so change it in Microsoft Ads.");
  const message = found.find((item) => item.Message)?.Message ?? (typeof (body as { message?: unknown })?.message === "string" ? (body as { message: string }).message : "");
  if (status >= 500 && !message) return new MicrosoftAdsError("Microsoft Ads is having trouble right now. Try again in a few minutes.");
  return new MicrosoftAdsError(`Microsoft Ads returned an error: ${(message || `status ${status}`).slice(0, 200)}`);
}

async function call<T>(url: string, access: string, init: { method?: "POST" | "PUT"; body: object; customerId?: string; accountId?: string }): Promise<T> {
  const app = requireApp();
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method ?? "POST",
      headers: {
        Authorization: `Bearer ${access}`,
        DeveloperToken: app.developerToken,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(init.customerId ? { CustomerId: init.customerId } : {}),
        ...(init.accountId ? { CustomerAccountId: init.accountId } : {}),
      },
      body: JSON.stringify(init.body),
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new MicrosoftAdsError("Couldn't reach Microsoft Ads. Try again in a minute.");
  }
  const data = (await response.json().catch(() => null)) as T | null;
  if (!response.ok) throw describeMicrosoftError(response.status, data);
  return (data ?? {}) as T;
}

/* Sign-in ------------------------------------------------------------------ */

export type MicrosoftTokens = { access: string; refresh: string; expiresAt: string };

async function tokenRequest(fields: Record<string, string>): Promise<MicrosoftTokens> {
  const app = requireApp();
  let response: Response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...fields, client_id: app.clientId, client_secret: app.clientSecret, scope: MICROSOFT_SCOPE }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch {
    throw new MicrosoftAdsError("Couldn't reach Microsoft. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!response.ok || !data.access_token) {
    if (data.error === "invalid_grant" && fields.grant_type === "refresh_token") throw new MicrosoftAdsError("Your Microsoft Ads connection has expired. Reconnect Microsoft Ads.", true);
    throw new MicrosoftAdsError(`Microsoft didn't accept the sign-in${data.error_description ? `: ${data.error_description.split("\n")[0].slice(0, 160)}` : ""}. Press Connect again.`);
  }
  // Microsoft may send a new refresh token each time; the old one should be dropped.
  const refresh = data.refresh_token ?? fields.refresh_token ?? "";
  if (!refresh) throw new MicrosoftAdsError("Microsoft didn't give a lasting connection. Try again.");
  return { access: data.access_token, refresh, expiresAt: new Date(Date.now() + (Number(data.expires_in) || 3600) * 1000).toISOString() };
}

export const exchangeMicrosoftCode = (code: string, redirectUri: string) => tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
export const refreshMicrosoftTokens = (refresh: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });

/* Accounts ----------------------------------------------------------------- */

export async function listMicrosoftAccounts(access: string): Promise<{ id: string; name: string; currency: string; active: boolean }[]> {
  const user = await call<{ User?: { Id?: string | number } }>(`${CUSTOMER_API}/User/Query`, access, { body: {} });
  const userId = user.User?.Id;
  if (userId === undefined || userId === null) throw new MicrosoftAdsError("Microsoft didn't say who signed in. Try again.");
  const found = await call<{ Accounts?: { Id?: string | number; Name?: string; Number?: string; CurrencyCode?: string; AccountLifeCycleStatus?: string; ParentCustomerId?: string | number }[] }>(`${CUSTOMER_API}/Accounts/Search`, access, {
    body: { Predicates: [{ Field: "UserId", Operator: "Equals", Value: String(userId) }], PageInfo: { Index: 0, Size: 100 } },
  });
  return (found.Accounts ?? [])
    .filter((account) => account.Id !== undefined && account.ParentCustomerId !== undefined)
    .map((account) => ({
      id: `${account.ParentCustomerId}:${account.Id}`,
      name: `${account.Name ?? "Microsoft Ads"}${account.Number ? ` (${account.Number})` : ""}`,
      currency: /^[A-Z]{3}$/.test(account.CurrencyCode ?? "") ? (account.CurrencyCode as string) : "USD",
      active: account.AccountLifeCycleStatus === "Active",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/* Campaigns ---------------------------------------------------------------- */

type CampaignRow = { Id?: string | number; Name?: string; Status?: string; DailyBudget?: number | null; BudgetType?: string | null; BudgetId?: string | number | null; CampaignType?: string };
export type ReportRow = Record<string, string>;

const number = (value: string | undefined) => {
  const parsed = Number((value ?? "").replace(/[,%\s]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

/** The report's CSV as rows keyed by column name. Pure, so tested. */
export function readReportCsv(csv: string): ReportRow[] {
  const table = parseTable(csv);
  const header = table.findIndex((row) => row.includes("CampaignId"));
  if (header < 0) return [];
  const names = table[header];
  return table.slice(header + 1).filter((row) => row.length === names.length && /^\d+$/.test(row[names.indexOf("CampaignId")] ?? "")).map((row) => Object.fromEntries(names.map((name, index) => [name, row[index]])));
}

/** Joins Microsoft's campaigns with their report rows. Pure, so tested. */
export function toMicrosoftCampaigns(rows: CampaignRow[], report: ReportRow[]): (Campaign & { budgetResource: string | null })[] {
  const totals = new Map<string, { spend: number; impressions: number; clicks: number; conversions: number }>();
  for (const row of report) {
    const total = totals.get(row.CampaignId) ?? { spend: 0, impressions: 0, clicks: 0, conversions: 0 };
    total.spend += number(row.Spend);
    total.impressions += number(row.Impressions);
    total.clicks += number(row.Clicks);
    total.conversions += number(row.ConversionsQualified ?? row.Conversions);
    totals.set(row.CampaignId, total);
  }
  return rows
    .filter((row) => row.Id !== undefined && row.Status !== "Deleted")
    .map((row) => {
      const id = String(row.Id);
      const stats = totals.get(id);
      const shared = row.BudgetId !== null && row.BudgetId !== undefined && Number(row.BudgetId) > 0;
      const daily = !shared && (row.BudgetType ?? "DailyBudgetStandard").startsWith("Daily") && Number(row.DailyBudget) > 0;
      const active = row.Status === "Active";
      return {
        id,
        name: row.Name ?? id,
        status: active ? "ACTIVE" : row.Status === "Paused" || row.Status === "BudgetAndManualPaused" ? "PAUSED" : (row.Status ?? "UNKNOWN").toUpperCase(),
        effectiveStatus: active ? "ACTIVE" : row.Status === "BudgetPaused" ? "OUT_OF_BUDGET" : (row.Status ?? "UNKNOWN").toUpperCase(),
        objective: row.CampaignType ?? "",
        dailyBudget: daily ? Number(row.DailyBudget) : null,
        spend: Math.round((stats?.spend ?? 0) * 100) / 100,
        impressions: stats?.impressions ?? 0,
        clicks: stats?.clicks ?? 0,
        leads: Math.round(stats?.conversions ?? 0),
        purchases: 0,
        frequency: 0,
        budgetResource: shared ? String(row.BudgetId) : null,
      };
    })
    .sort((a, b) => b.spend - a.spend);
}

/** Daily totals for the whole account from the same report. Pure, so tested. */
export function microsoftDaily(report: ReportRow[], days: number, today?: string): DailyPoint[] {
  return fillDays(report.filter((row) => /^\d{4}-\d{2}-\d{2}/.test(row.TimePeriod ?? "")).map((row) => ({ date: row.TimePeriod.slice(0, 10), spend: number(row.Spend), results: number(row.ConversionsQualified ?? row.Conversions) })), days, today);
}

async function campaignsOf(access: string, ref: { customerId: string; accountId: string }): Promise<CampaignRow[]> {
  const rows = new Map<string, CampaignRow>();
  for (const type of CAMPAIGN_TYPES) {
    try {
      const data = await call<{ Campaigns?: CampaignRow[] }>(`${CAMPAIGN_API}/Campaigns/QueryByAccountId`, access, { body: { AccountId: ref.accountId, CampaignType: type }, ...ref });
      for (const row of data.Campaigns ?? []) if (row.Id !== undefined) rows.set(String(row.Id), row);
    } catch (error) {
      // Search is the main type; others may not be available on every account.
      if (type === "Search" || (error instanceof MicrosoftAdsError && error.expired)) throw error;
    }
  }
  return [...rows.values()];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The last `days` days, by campaign and day. Waits up to about 40 seconds for Microsoft to make it. */
async function performanceReport(access: string, ref: { customerId: string; accountId: string }, days: number): Promise<ReportRow[]> {
  const end = new Date();
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  const day = (date: Date) => ({ Day: date.getUTCDate(), Month: date.getUTCMonth() + 1, Year: date.getUTCFullYear() });
  const submitted = await call<{ ReportRequestId?: string }>(`${REPORT_API}/GenerateReport/Submit`, access, {
    ...ref,
    body: {
      ReportRequest: {
        Type: "CampaignPerformanceReportRequest",
        ReportName: "Merismos",
        Format: "Csv",
        FormatVersion: "2.0",
        ExcludeReportHeader: true,
        ExcludeReportFooter: true,
        ExcludeColumnHeaders: false,
        ReturnOnlyCompleteData: false,
        Aggregation: "Daily",
        Columns: ["TimePeriod", "CampaignId", "CampaignName", "Spend", "Impressions", "Clicks", "ConversionsQualified"],
        Scope: { AccountIds: [ref.accountId] },
        Time: { CustomDateRangeStart: day(start), CustomDateRangeEnd: day(end) },
      },
    },
  });
  if (!submitted.ReportRequestId) throw new MicrosoftAdsError("Microsoft didn't start the report. Try again.");
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await sleep(attempt < 5 ? 1000 : 2500);
    const polled = await call<{ ReportRequestStatus?: { Status?: string; ReportDownloadUrl?: string | null } }>(`${REPORT_API}/GenerateReport/Poll`, access, { ...ref, body: { ReportRequestId: submitted.ReportRequestId } });
    const status = polled.ReportRequestStatus?.Status;
    if (status === "Error") throw new MicrosoftAdsError("Microsoft couldn't make the report. Try again.");
    if (status !== "Success") continue;
    const url = polled.ReportRequestStatus?.ReportDownloadUrl;
    // Success with no address means there was nothing to report.
    if (!url) return [];
    const download = await fetch(url, { signal: AbortSignal.timeout(30_000), cache: "no-store" }).catch(() => null);
    if (!download?.ok) throw new MicrosoftAdsError("Couldn't download the Microsoft report. Try again.");
    const file = firstFileInZip(new Uint8Array(await download.arrayBuffer()));
    if (!file) throw new MicrosoftAdsError("The Microsoft report couldn't be opened. Try again.");
    return readReportCsv(file.data.toString("utf8"));
  }
  throw new MicrosoftAdsError("Microsoft is taking a long time to make the report. Try again in a minute.");
}

export async function microsoftCampaignsAndDaily(access: string, accountRef: string, days = 30): Promise<{ campaigns: (Campaign & { budgetResource: string | null })[]; daily: DailyPoint[] }> {
  const ref = parseMicrosoftAccount(accountRef);
  if (!ref) throw new MicrosoftAdsError("The saved Microsoft Ads account looks wrong. Pick it again.");
  const [rows, report] = await Promise.all([campaignsOf(access, ref), performanceReport(access, ref, days)]);
  return { campaigns: toMicrosoftCampaigns(rows, report), daily: microsoftDaily(report, days) };
}

async function updateCampaign(access: string, accountRef: string, change: { Id: string; Status?: "Active" | "Paused"; DailyBudget?: number }) {
  const ref = parseMicrosoftAccount(accountRef);
  if (!ref) throw new MicrosoftAdsError("The saved Microsoft Ads account looks wrong. Pick it again.");
  const result = await call<{ PartialErrors?: ApiError[] | null }>(`${CAMPAIGN_API}/Campaigns`, access, { method: "PUT", ...ref, body: { AccountId: ref.accountId, Campaigns: [change] } });
  if (result.PartialErrors?.length) throw describeMicrosoftError(400, result.PartialErrors);
}

export const setMicrosoftCampaignStatus = (access: string, accountRef: string, campaignId: string, status: "Active" | "Paused") => updateCampaign(access, accountRef, { Id: campaignId, Status: status });
export const setMicrosoftCampaignBudget = (access: string, accountRef: string, campaignId: string, amount: number) => updateCampaign(access, accountRef, { Id: campaignId, DailyBudget: Math.round(amount * 100) / 100 });
