import type { SalesSummary } from "@/lib/ads/types";

/**
 * Read-only numbers from HubSpot: new contacts, how many came from paid
 * social, and deals won. With ad spend they give the true cost of a customer.
 */

const API = "https://api.hubapi.com";

export class HubSpotError extends Error {}

function hubspotKey(): string | undefined {
  return process.env.HUBSPOT_SERVICE_KEY?.trim() || undefined;
}

export function hubspotReady(): boolean {
  return hubspotKey() !== undefined;
}

async function call<T>(path: string, body?: object): Promise<T> {
  const key = hubspotKey();
  if (!key) throw new HubSpotError("Add HUBSPOT_SERVICE_KEY to .env.local.");
  let response: Response;
  try {
    response = await fetch(API + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch {
    throw new HubSpotError("Couldn't reach HubSpot.");
  }
  if (response.status === 401) throw new HubSpotError("HubSpot rejected the key. Check HUBSPOT_SERVICE_KEY.");
  if (response.status === 403) throw new HubSpotError("The HubSpot key can't read contacts or deals. Give it the crm.objects.contacts.read and crm.objects.deals.read scopes.");
  if (!response.ok) throw new HubSpotError(`HubSpot returned an error (${response.status}).`);
  return (await response.json()) as T;
}

type SearchResult = { total: number; results: { properties: Record<string, string | null> }[]; paging?: { next?: { after: string } } };

async function count(object: "contacts" | "deals", filters: object[]): Promise<number> {
  const data = await call<SearchResult>(`/crm/v3/objects/${object}/search`, { limit: 1, filterGroups: [{ filters }] });
  return data.total;
}

export async function salesSummary(days = 30): Promise<SalesSummary> {
  const since = String(Date.now() - days * 24 * 60 * 60 * 1000);
  const [account, pipelines] = await Promise.all([
    call<{ companyCurrency?: string }>("/account-info/v3/details"),
    call<{ results: { stages: { id: string; metadata?: { isClosed?: string; probability?: string } }[] }[] }>("/crm/v3/pipelines/deals"),
  ]);
  const wonStages = pipelines.results.flatMap((pipeline) => pipeline.stages.filter((stage) => stage.metadata?.isClosed === "true" && Number(stage.metadata?.probability) === 1).map((stage) => stage.id));

  const [newContacts, fromPaidSocial] = await Promise.all([
    count("contacts", [{ propertyName: "createdate", operator: "GTE", value: since }]),
    count("contacts", [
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
      const data = await call<SearchResult>("/crm/v3/objects/deals/search", {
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
