import type { AdsSummary, Campaign, Finding } from "./types.ts";

/**
 * The daily ads check: plain rules over the last 30 days, each with one
 * suggested fix. Nothing here changes an ad; fixes run only after approval.
 * Pure, so it can be tested without a Meta account.
 */

// Meta reports overlapping lead types; the first one present is the total.
const LEAD_TYPES = ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead", "complete_registration", "offsite_conversion.fb_pixel_complete_registration"];
const PURCHASE_TYPES = ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"];
// Objectives where no leads or sales means the campaign isn't working.
const RESULT_OBJECTIVES = /LEAD|SALES|CONVERSION|PRODUCT_CATALOG/i;
// Currencies Meta counts in whole units; the rest are in cents.
const WHOLE_UNIT_CURRENCIES = new Set(["CLP", "COP", "CRC", "HUF", "ISK", "IDR", "JPY", "KRW", "PYG", "TWD", "VND"]);

type MetaAction = { action_type: string; value: string };
export type MetaCampaignRow = { id: string; name: string; status?: string; effective_status?: string; objective?: string; daily_budget?: string };
export type MetaInsightRow = { campaign_id: string; spend?: string; impressions?: string; clicks?: string; frequency?: string; actions?: MetaAction[] };

export function minorUnit(currency: string): number {
  return WHOLE_UNIT_CURRENCIES.has(currency.toUpperCase()) ? 1 : 100;
}

function firstPresent(actions: MetaAction[] | undefined, types: string[]): number {
  for (const type of types) {
    const found = actions?.find((action) => action.action_type === type);
    if (found) return Number(found.value) || 0;
  }
  return 0;
}

/** Joins Meta's campaign list with its insights rows. */
export function toCampaigns(rows: MetaCampaignRow[], insights: MetaInsightRow[], currency: string): Campaign[] {
  const byId = new Map(insights.map((row) => [row.campaign_id, row]));
  const unit = minorUnit(currency);
  return rows
    .map((row) => {
      const stats = byId.get(row.id);
      return {
        id: row.id,
        name: row.name,
        status: row.status ?? "UNKNOWN",
        effectiveStatus: row.effective_status ?? row.status ?? "UNKNOWN",
        objective: row.objective ?? "",
        dailyBudget: row.daily_budget ? Number(row.daily_budget) / unit : null,
        spend: Number(stats?.spend ?? 0),
        impressions: Number(stats?.impressions ?? 0),
        clicks: Number(stats?.clicks ?? 0),
        leads: firstPresent(stats?.actions, LEAD_TYPES),
        purchases: firstPresent(stats?.actions, PURCHASE_TYPES),
        frequency: Number(stats?.frequency ?? 0),
      };
    })
    .sort((a, b) => b.spend - a.spend);
}

export function summarise(campaigns: Campaign[]): AdsSummary {
  const total = (pick: (campaign: Campaign) => number) => campaigns.reduce((sum, campaign) => sum + pick(campaign), 0);
  const spend = total((c) => c.spend);
  const leads = total((c) => c.leads);
  const impressions = total((c) => c.impressions);
  const clicks = total((c) => c.clicks);
  return {
    spend,
    impressions,
    clicks,
    leads,
    purchases: total((c) => c.purchases),
    costPerLead: leads > 0 ? spend / leads : null,
    clickRate: impressions > 0 ? clicks / impressions : null,
  };
}

function roundBudget(value: number): number {
  return value >= 20 ? Math.round(value) : Math.round(value * 100) / 100;
}

export function auditCampaigns(campaigns: Campaign[], money: (amount: number) => string): Finding[] {
  const findings: Finding[] = [];
  const totalSpend = campaigns.reduce((sum, c) => sum + c.spend, 0);
  if (totalSpend <= 0) return findings;
  const resultCampaigns = campaigns.filter((c) => RESULT_OBJECTIVES.test(c.objective));
  const resultSpend = resultCampaigns.reduce((sum, c) => sum + c.spend, 0);
  const resultLeads = resultCampaigns.reduce((sum, c) => sum + c.leads, 0);
  const averageCost = resultLeads > 0 ? resultSpend / resultLeads : null;
  const add = (finding: Omit<Finding, "id">) => findings.push({ ...finding, id: `${finding.campaignId}:${findings.length}` });

  for (const c of campaigns) {
    const active = c.effectiveStatus === "ACTIVE";
    const share = c.spend / totalSpend;
    const costPerLead = c.leads > 0 ? c.spend / c.leads : null;
    const wantsResults = RESULT_OBJECTIVES.test(c.objective);

    if (active && wantsResults && c.leads + c.purchases === 0 && (averageCost ? c.spend >= 2 * averageCost && share >= 0.1 : share >= 0.15)) {
      add({
        severity: "high",
        campaignId: c.id,
        campaignName: c.name,
        title: "Spending money with no leads",
        detail: `${money(c.spend)} spent in 30 days and not one lead or sale${averageCost ? `, while your other campaigns get a lead for about ${money(averageCost)}` : ""}. Pausing it saves that money for what works.`,
        action: { type: "pause" },
      });
      continue;
    }

    if (active && averageCost && costPerLead && costPerLead > 2 * averageCost && share >= 0.1) {
      add({
        severity: "medium",
        campaignId: c.id,
        campaignName: c.name,
        title: "Leads cost much more than average",
        detail: `Each lead costs ${money(costPerLead)}, more than twice your average of ${money(averageCost)}. Spending less here and more on cheaper campaigns gets more leads for the same money.`,
        action: c.dailyBudget ? { type: "budget", from: c.dailyBudget, to: roundBudget(c.dailyBudget * 0.7) } : undefined,
      });
    }

    if (active && c.frequency > 4) {
      add({
        severity: "medium",
        campaignId: c.id,
        campaignName: c.name,
        title: "The same people keep seeing it",
        detail: `On average each person has seen this campaign ${c.frequency.toFixed(1)} times. People stop noticing ads they've seen this often. Fresh ads usually fix it.`,
        action: { type: "new-ads" },
      });
    } else if (active && c.impressions >= 5_000 && c.clicks / c.impressions < 0.006) {
      add({
        severity: "medium",
        campaignId: c.id,
        campaignName: c.name,
        title: "Few people click",
        detail: `Only ${((c.clicks / c.impressions) * 100).toFixed(2)}% of people who saw it clicked (around 1% is typical). A new headline or opening line is the usual fix.`,
        action: { type: "new-ads" },
      });
    }

    if (active && averageCost && costPerLead && c.leads >= 3 && costPerLead <= 0.7 * averageCost && c.dailyBudget) {
      add({
        severity: "good",
        campaignId: c.id,
        campaignName: c.name,
        title: "Your best campaign: give it more",
        detail: `Leads here cost ${money(costPerLead)}, well below your average of ${money(averageCost)}. A modest budget increase usually brings more leads at a similar cost.`,
        action: { type: "budget", from: c.dailyBudget, to: roundBudget(c.dailyBudget * 1.2) },
      });
    }
  }

  const order = { high: 0, medium: 1, good: 2 };
  return findings.sort((a, b) => order[a.severity] - order[b.severity]);
}
