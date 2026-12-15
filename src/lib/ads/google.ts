import { fillDays, minorUnit } from "./audit.ts";
import type { Campaign, DailyPoint } from "./types.ts";

/**
 * Google Ads API over plain REST. Since 9 Sept 2026 there's no developer
 * token: access comes from the Google Cloud project that owns the OAuth
 * client (GOOGLE_ADS_CLIENT_ID / GOOGLE_ADS_CLIENT_SECRET). Requests carry the
 * person's access token, plus login-customer-id when they reach an account
 * through a manager (MCC) account.
 */

const VERSION = "v26";
const API = `https://googleads.googleapis.com/${VERSION}`;
const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const GOOGLE_ADS_SCOPE = "https://www.googleapis.com/auth/adwords";

export class GoogleAdsError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function googleApp(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_ADS_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function requireApp() {
  const app = googleApp();
  if (!app) throw new GoogleAdsError("Google Ads isn't set up: add GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET.");
  return app;
}

/* Sign-in ------------------------------------------------------------------ */

/** `scope` is Google Ads by default; Search Console asks for its own (src/lib/seo/search-console.ts). */
export function googleLoginUrl(redirectUri: string, state: string, scope: string = GOOGLE_ADS_SCOPE): string {
  const app = requireApp();
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scope);
  // offline + consent: Google only hands out a lasting (refresh) token this way.
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);
  return url.toString();
}

export type GoogleTokens = { access: string; refresh: string; expiresAt: string };

const EXPIRED = "Your Google connection has expired. Reconnect Google Ads.";

async function tokenRequest(fields: Record<string, string>): Promise<GoogleTokens & { scope: string }> {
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
    throw new GoogleAdsError("Couldn't reach Google. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };
  if (!response.ok || !data.access_token) {
    if (data.error === "invalid_grant") {
      // On a fresh sign-in the one-time code was refused (used twice, or too old).
      if (fields.grant_type === "authorization_code") throw new GoogleAdsError("Google didn't accept the sign-in code. Press Connect again.");
      // On a refresh: the person removed access, or (while the Google app is in
      // Testing) the 7-day limit on test connections passed.
      throw new GoogleAdsError(EXPIRED, true);
    }
    throw new GoogleAdsError(`Google didn't accept the sign-in${data.error_description ? `: ${data.error_description.slice(0, 160)}` : ` (${response.status})`}.`);
  }
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? fields.refresh_token ?? "",
    expiresAt: new Date(Date.now() + (Number(data.expires_in) || 3600) * 1000).toISOString(),
    scope: data.scope ?? "",
  };
}

export async function exchangeGoogleCode(
  code: string,
  redirectUri: string,
  need: { scope: string; missing: string } = { scope: GOOGLE_ADS_SCOPE, missing: "Google didn't share access to your ads. Try again and tick the box for Google Ads." },
): Promise<GoogleTokens> {
  const tokens = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  if (!tokens.scope.split(" ").includes(need.scope)) throw new GoogleAdsError(need.missing);
  if (!tokens.refresh) throw new GoogleAdsError("Google didn't give a lasting connection. Try again.");
  return { access: tokens.access, refresh: tokens.refresh, expiresAt: tokens.expiresAt };
}

export async function refreshGoogleTokens(refresh: string): Promise<GoogleTokens> {
  const tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: refresh });
  return { access: tokens.access, refresh: tokens.refresh, expiresAt: tokens.expiresAt };
}

/* Calls -------------------------------------------------------------------- */

/** An ad account, and the manager account it's reached through (if any). */
export type GoogleAccountRef = { customerId: string; loginCustomerId: string | null };

/** Saved account IDs look like "1234567890" or "1234567890:9876543210" (account:manager). */
export function parseAccountId(id: string): GoogleAccountRef | null {
  const match = /^(\d{10})(?::(\d{10}))?$/.exec(id);
  return match ? { customerId: match[1], loginCustomerId: match[2] ?? null } : null;
}

export function formatAccountId(ref: GoogleAccountRef): string {
  return ref.loginCustomerId && ref.loginCustomerId !== ref.customerId ? `${ref.customerId}:${ref.loginCustomerId}` : ref.customerId;
}

type GoogleFailure = {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: { errors?: { errorCode?: Record<string, string>; message?: string }[] }[];
  };
};

/** Turns Google's error into one plain sentence. Exported for tests. */
export function describeGoogleError(status: number, body: GoogleFailure): GoogleAdsError {
  const error = body.error;
  const first = error?.details?.flatMap((detail) => detail.errors ?? [])[0];
  const code = first?.errorCode ? Object.values(first.errorCode)[0] : undefined;
  const message = first?.message ?? error?.message ?? `HTTP ${status}`;

  // Google answers 401 for problems with the login itself, not only for old
  // tokens, so only token problems count as "expired".
  const auth = first?.errorCode?.authenticationError;
  if (auth === "NOT_ADS_USER") {
    return new GoogleAdsError("This Google login doesn't have a Google Ads account. Connect with the login you use at ads.google.com, or create an ad account there first.");
  }
  if (auth === "TWO_STEP_VERIFICATION_NOT_ENROLLED" || auth === "ADVANCED_PROTECTION_NOT_ENROLLED") {
    return new GoogleAdsError("Google needs 2-Step Verification on this Google login before apps can use Google Ads. Turn it on at myaccount.google.com/security, then connect again.");
  }
  if (auth && !auth.startsWith("OAUTH_TOKEN")) {
    return new GoogleAdsError(`Google turned down this login (${auth}): ${message.slice(0, 160)}`);
  }
  if (status === 401 || auth) return new GoogleAdsError(EXPIRED, true);
  if (code === "CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION" || code === "ACTION_NOT_PERMITTED" || code === "DEVELOPER_TOKEN_NOT_APPROVED") {
    return new GoogleAdsError("Google only lets Merismos use test accounts so far. In Google Cloud, open Google Ads API → Overview and apply for Explorer access (docs/07, Google step 7).");
  }
  if (/has not been used in project|is disabled/i.test(message)) {
    return new GoogleAdsError("The Google Ads API is switched off in your Google Cloud project. Turn it on under APIs & Services → Library (docs/07, Google step 2).");
  }
  if (code === "USER_PERMISSION_DENIED") {
    return new GoogleAdsError("This Google login can't open that ad account. If it sits under a manager account, reconnect with a login that can see it.");
  }
  if (code === "CUSTOMER_NOT_ENABLED") return new GoogleAdsError("That Google Ads account isn't active. It may be new, cancelled or suspended.");
  if (status === 429 || (first?.errorCode && "quotaError" in first.errorCode)) {
    return new GoogleAdsError("Google's daily limit for Merismos was reached. Try again later.");
  }
  return new GoogleAdsError(`Google Ads returned an error: ${message.slice(0, 200)}`);
}

async function call<T>(token: string, path: string, init: { body?: object; loginCustomerId?: string | null } = {}): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (init.body) headers["Content-Type"] = "application/json";
  if (init.loginCustomerId) headers["login-customer-id"] = init.loginCustomerId;
  let response: Response;
  try {
    response = await fetch(`${API}/${path}`, {
      method: init.body ? "POST" : "GET",
      headers,
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new GoogleAdsError("Couldn't reach Google Ads. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as T & GoogleFailure;
  if (!response.ok || (data as GoogleFailure).error) throw describeGoogleError(response.status, data);
  return data;
}

/** Runs a GAQL query, following pages (10,000 rows each) up to a sensible cap. */
async function search<Row>(token: string, ref: GoogleAccountRef, query: string, maxPages = 3): Promise<Row[]> {
  const rows: Row[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const data = await call<{ results?: Row[]; nextPageToken?: string }>(token, `customers/${ref.customerId}/googleAds:search`, {
      body: pageToken ? { query, pageToken } : { query },
      loginCustomerId: ref.loginCustomerId,
    });
    rows.push(...(data.results ?? []));
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return rows;
}

export type GoogleAdAccount = { id: string; name: string; currency: string; active: boolean };

type CustomerRow = { customer: { id: string; descriptiveName?: string; currencyCode?: string; manager?: boolean; status?: string } };
type ClientRow = { customerClient: { id: string; descriptiveName?: string; currencyCode?: string; manager?: boolean; status?: string } };

/**
 * Every ad account the person can reach: the ones they have direct access to,
 * plus the client accounts under any manager account they can open.
 */
export async function listGoogleAccounts(token: string): Promise<GoogleAdAccount[]> {
  const { resourceNames = [] } = await call<{ resourceNames?: string[] }>(token, "customers:listAccessibleCustomers");
  const ids = resourceNames.map((name) => name.replace("customers/", "")).filter((id) => /^\d{10}$/.test(id)).slice(0, 25);
  const accounts = new Map<string, GoogleAdAccount>();

  for (const id of ids) {
    let details: CustomerRow["customer"] | undefined;
    try {
      [details] = (await search<CustomerRow>(token, { customerId: id, loginCustomerId: null }, "SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager, customer.status FROM customer LIMIT 1", 1)).map((row) => row.customer);
    } catch (error) {
      // An account that can't be opened (cancelled, no permission) is skipped, not fatal.
      // Problems with the login or the project stop here, so their message shows.
      if (error instanceof GoogleAdsError && !error.expired && !/Explorer|switched off|2-Step|turned down this login|doesn't have a Google Ads/.test(error.message)) continue;
      throw error;
    }
    if (!details) continue;

    if (!details.manager) {
      accounts.set(id, { id, name: details.descriptiveName || `Google Ads ${dashed(id)}`, currency: details.currencyCode ?? "USD", active: details.status === "ENABLED" });
      continue;
    }

    const clients = await search<ClientRow>(
      token,
      { customerId: id, loginCustomerId: id },
      "SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code, customer_client.manager, customer_client.status FROM customer_client WHERE customer_client.manager = FALSE AND customer_client.level <= 2",
      1,
    ).catch(() => [] as ClientRow[]);
    for (const { customerClient: client } of clients) {
      if (accounts.has(client.id)) continue;
      accounts.set(client.id, {
        id: formatAccountId({ customerId: client.id, loginCustomerId: id }),
        name: client.descriptiveName || `Google Ads ${dashed(client.id)}`,
        currency: client.currencyCode ?? "USD",
        active: client.status === "ENABLED",
      });
    }
  }
  return [...accounts.values()];
}

export function dashed(id: string): string {
  return id.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");
}

/* Campaigns ---------------------------------------------------------------- */

type CampaignRow = {
  campaign: { id: string; name: string; status: string; servingStatus?: string; advertisingChannelType?: string; biddingStrategyType?: string };
  campaignBudget?: { resourceName?: string; amountMicros?: string; explicitlyShared?: boolean };
};
type MetricsRow = { campaign: { id: string }; metrics?: { costMicros?: string; impressions?: string; clicks?: string; conversions?: number } };

/** A Google campaign in the shape the Ads screen uses, plus its budget's address for changes. */
export type GoogleCampaign = Campaign & { budgetResource: string | null };

// Bidding that optimises for conversions, so zero conversions means it isn't working.
const CONVERSION_BIDDING = new Set(["MAXIMIZE_CONVERSIONS", "MAXIMIZE_CONVERSION_VALUE", "TARGET_CPA", "TARGET_ROAS"]);

/** Joins the campaign list with its numbers. Pure, so it can be tested. */
export function toGoogleCampaigns(rows: CampaignRow[], metrics: MetricsRow[]): GoogleCampaign[] {
  const byId = new Map(metrics.map((row) => [row.campaign.id, row.metrics ?? {}]));
  return rows
    .map(({ campaign, campaignBudget }) => {
      const stats = byId.get(campaign.id) ?? {};
      const enabled = campaign.status === "ENABLED";
      const serving = !campaign.servingStatus || campaign.servingStatus === "SERVING";
      const shared = campaignBudget?.explicitlyShared === true;
      return {
        id: campaign.id,
        name: campaign.name,
        // The screen speaks Meta's words: ACTIVE and PAUSED.
        status: enabled ? "ACTIVE" : campaign.status === "PAUSED" ? "PAUSED" : campaign.status,
        effectiveStatus: enabled ? (serving ? "ACTIVE" : campaign.servingStatus ?? "ACTIVE") : campaign.status === "PAUSED" ? "PAUSED" : campaign.status,
        objective: CONVERSION_BIDDING.has(campaign.biddingStrategyType ?? "") ? "CONVERSIONS" : campaign.advertisingChannelType ?? "",
        dailyBudget: !shared && campaignBudget?.amountMicros ? Number(campaignBudget.amountMicros) / 1_000_000 : null,
        spend: Number(stats.costMicros ?? 0) / 1_000_000,
        impressions: Number(stats.impressions ?? 0),
        clicks: Number(stats.clicks ?? 0),
        // Google shares credit, so conversions can be fractional.
        leads: Math.round(Number(stats.conversions ?? 0)),
        purchases: 0,
        frequency: 0,
        budgetResource: !shared ? campaignBudget?.resourceName ?? null : null,
      };
    })
    .sort((a, b) => b.spend - a.spend);
}

export async function googleCampaignsWithStats(token: string, ref: GoogleAccountRef, days = 30): Promise<GoogleCampaign[]> {
  const range = days <= 7 ? "LAST_7_DAYS" : days <= 14 ? "LAST_14_DAYS" : "LAST_30_DAYS";
  const [rows, metrics] = await Promise.all([
    search<CampaignRow>(
      token,
      ref,
      "SELECT campaign.id, campaign.name, campaign.status, campaign.serving_status, campaign.advertising_channel_type, campaign.bidding_strategy_type, campaign_budget.resource_name, campaign_budget.amount_micros, campaign_budget.explicitly_shared FROM campaign WHERE campaign.status IN ('ENABLED', 'PAUSED')",
    ),
    search<MetricsRow>(
      token,
      ref,
      `SELECT campaign.id, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM campaign WHERE campaign.status IN ('ENABLED', 'PAUSED') AND segments.date DURING ${range}`,
    ),
  ]);
  return toGoogleCampaigns(rows, metrics);
}

/** Spend and conversions per day for the whole account. */
export async function googleDailyStats(token: string, ref: GoogleAccountRef, days = 30): Promise<DailyPoint[]> {
  const range = days <= 7 ? "LAST_7_DAYS" : days <= 14 ? "LAST_14_DAYS" : "LAST_30_DAYS";
  const rows = await search<{ segments?: { date?: string }; metrics?: { costMicros?: string; conversions?: number } }>(
    token,
    ref,
    `SELECT segments.date, metrics.cost_micros, metrics.conversions FROM customer WHERE segments.date DURING ${range}`,
  );
  return fillDays(rows.map((row) => ({ date: row.segments?.date ?? "", spend: Number(row.metrics?.costMicros ?? 0) / 1_000_000, results: Number(row.metrics?.conversions ?? 0) })), days);
}

export async function setGoogleCampaignStatus(token: string, ref: GoogleAccountRef, campaignId: string, status: "ENABLED" | "PAUSED"): Promise<void> {
  await call(token, `customers/${ref.customerId}/campaigns:mutate`, {
    body: { operations: [{ update: { resourceName: `customers/${ref.customerId}/campaigns/${campaignId}`, status }, updateMask: "status" }] },
    loginCustomerId: ref.loginCustomerId,
  });
}

/** Budgets are in micros (millionths) and must be a whole number of the currency's smallest unit. */
export function budgetMicros(amount: number, currency: string): number {
  const unit = minorUnit(currency);
  return Math.round(amount * unit) * (1_000_000 / unit);
}

export async function setGoogleCampaignBudget(token: string, ref: GoogleAccountRef, budgetResource: string, amount: number, currency: string): Promise<void> {
  if (!budgetResource.startsWith(`customers/${ref.customerId}/campaignBudgets/`)) throw new GoogleAdsError("That budget isn't in your connected Google Ads account.");
  await call(token, `customers/${ref.customerId}/campaignBudgets:mutate`, {
    body: { operations: [{ update: { resourceName: budgetResource, amountMicros: String(budgetMicros(amount, currency)) }, updateMask: "amount_micros" }] },
    loginCustomerId: ref.loginCustomerId,
  });
}
