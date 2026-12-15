import type { SalesSummary } from "@/lib/ads/types";

/**
 * Read-only numbers from HubSpot: new contacts, how many came from paid
 * social, and deals won. With ad spend they give the true cost of a customer.
 * Every call takes the token to use: a workspace's own HubSpot connection, or
 * the single-company service key from .env.local.
 */

const API = "https://api.hubapi.com";

export class HubSpotError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

/** The service key from .env.local: one HubSpot for the whole app, used until the HubSpot app is set up. */
export function hubspotServiceKey(): string | undefined {
  return process.env.HUBSPOT_SERVICE_KEY?.trim() || undefined;
}

async function call<T>(token: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new HubSpotError("Couldn't reach HubSpot.");
  }
  if (response.status === 401) throw new HubSpotError("HubSpot no longer accepts this connection. Connect HubSpot again.", true);
  if (response.status === 403) throw new HubSpotError("HubSpot didn't allow reading contacts or deals. Reconnect and allow access to contacts and deals.");
  if (!response.ok) throw new HubSpotError(`HubSpot returned an error (${response.status}).`);
  return (await response.json()) as T;
}

/** The account's ID and currency. */
export function accountDetails(token: string): Promise<{ portalId?: number; companyCurrency?: string }> {
  return call(token, "/account-info/v3/details");
}

type SearchResult = { total: number; results: { properties: Record<string, string | null> }[]; paging?: { next?: { after: string } } };

async function count(token: string, object: "contacts" | "deals", filters: object[]): Promise<number> {
  const data = await call<SearchResult>(token, `/crm/v3/objects/${object}/search`, { limit: 1, filterGroups: [{ filters }] });
  return data.total;
}

export async function salesSummary(token: string, days = 30): Promise<SalesSummary> {
  const since = String(Date.now() - days * 24 * 60 * 60 * 1000);
  const [account, pipelines] = await Promise.all([
    accountDetails(token).catch(() => ({ companyCurrency: undefined })),
    call<{ results: { stages: { id: string; metadata?: { isClosed?: string; probability?: string } }[] }[] }>(token, "/crm/v3/pipelines/deals"),
  ]);
  const wonStages = pipelines.results.flatMap((pipeline) => pipeline.stages.filter((stage) => stage.metadata?.isClosed === "true" && Number(stage.metadata?.probability) === 1).map((stage) => stage.id));

  const [newContacts, fromPaidSocial] = await Promise.all([
    count(token, "contacts", [{ propertyName: "createdate", operator: "GTE", value: since }]),
    count(token, "contacts", [
      { propertyName: "createdate", operator: "GTE", value: since },
      { propertyName: "hs_analytics_source", operator: "EQ", value: "PAID_SOCIAL" },
    ]),
  ]);

  let wonDeals = 0;
  let wonAmount = 0;
  if (wonStages.length) {
    let after: string | undefined;
    // Up to 500 won deals is plenty for a monthly view.
    for (let page = 0; page < 5; page += 1) {
      const data = await call<SearchResult>(token, "/crm/v3/objects/deals/search", {
        limit: 100,
        after,
        properties: ["amount"],
        filterGroups: [{ filters: [
          { propertyName: "dealstage", operator: "IN", values: wonStages },
          { propertyName: "closedate", operator: "GTE", value: since },
        ] }],
      });
      wonDeals = data.total;
      wonAmount += data.results.reduce((sum, deal) => sum + (Number(deal.properties.amount) || 0), 0);
      after = data.paging?.next?.after;
      if (!after) break;
    }
  }

  return { days, newContacts, fromPaidSocial, wonDeals, wonAmount, currency: account.companyCurrency ?? "USD" };
}

// --- Who not to cold-email ------------------------------------------------------

type ContactProperties = Record<string, string | null | undefined>;

/**
 * Why HubSpot says this person shouldn't get a cold email, or null: they
 * unsubscribed from all email, they're a customer, or a deal is open with
 * them. Pure.
 */
export function holdReason(properties: ContactProperties): string | null {
  if (properties.hs_email_optout === "true") return "unsubscribed in HubSpot";
  const stage = properties.lifecyclestage ?? "";
  if (stage === "customer" || stage === "evangelist") return "a customer in HubSpot";
  if (stage === "opportunity") return "in an open deal in HubSpot";
  if (Number(properties.num_associated_deals ?? 0) > 0) return "has a deal in HubSpot";
  return null;
}

/**
 * Looks the emails up in HubSpot, 100 at a time, and returns the ones to
 * leave out with the reason. Emails HubSpot doesn't know are fine to email.
 * Read-only: needs only permission to read contacts.
 */
export async function hubspotHolds(token: string, emails: string[]): Promise<Map<string, string>> {
  const held = new Map<string, string>();
  const unique = [...new Set(emails.map((email) => email.trim().toLowerCase()).filter(Boolean))].slice(0, 1000);
  for (let start = 0; start < unique.length; start += 100) {
    const data = await call<{ results?: { properties: ContactProperties }[] }>(token, "/crm/v3/objects/contacts/batch/read", {
      idProperty: "email",
      inputs: unique.slice(start, start + 100).map((id) => ({ id })),
      properties: ["email", "hs_email_optout", "lifecyclestage", "num_associated_deals"],
      propertiesWithHistory: [],
    });
    for (const contact of data.results ?? []) {
      const reason = holdReason(contact.properties);
      const email = contact.properties.email?.toLowerCase();
      if (reason && email) held.set(email, reason);
    }
  }
  return held;
}
