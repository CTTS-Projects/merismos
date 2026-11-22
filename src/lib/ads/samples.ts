import { auditCampaigns, summarise } from "./audit.ts";
import type { AdDrafts, AdsCheck, Campaign } from "./types.ts";

/** Made-up numbers for Example mode, so the Ads screen can be explored without an account. */

const campaigns: Campaign[] = [
  { id: "c1", name: "Demo requests · Founders", status: "ACTIVE", effectiveStatus: "ACTIVE", objective: "OUTCOME_LEADS", dailyBudget: 60, spend: 1620, impressions: 98000, clicks: 1450, leads: 54, purchases: 0, frequency: 2.1 },
  { id: "c2", name: "Free trial · Lookalike", status: "ACTIVE", effectiveStatus: "ACTIVE", objective: "OUTCOME_LEADS", dailyBudget: 40, spend: 1180, impressions: 61000, clicks: 520, leads: 9, purchases: 0, frequency: 3.2 },
  { id: "c3", name: "Webinar sign-ups", status: "ACTIVE", effectiveStatus: "ACTIVE", objective: "OUTCOME_LEADS", dailyBudget: 25, spend: 690, impressions: 22000, clicks: 140, leads: 0, purchases: 0, frequency: 4.6 },
  { id: "c4", name: "Brand awareness", status: "PAUSED", effectiveStatus: "PAUSED", objective: "OUTCOME_AWARENESS", dailyBudget: null, spend: 210, impressions: 80000, clicks: 160, leads: 0, purchases: 0, frequency: 1.4 },
];

export function sampleAdsCheck(): AdsCheck {
  const money = (amount: number) => `$${amount.toFixed(amount >= 100 ? 0 : 2)}`;
  return {
    mode: "development",
    platform: "meta",
    accountId: "act_example",
    accountName: "Example ad account",
    currency: "USD",
    days: 30,
    checkedAt: new Date().toISOString(),
    campaigns,
    summary: summarise(campaigns),
    findings: auditCampaigns(campaigns, money),
    sales: { days: 30, newContacts: 71, fromPaidSocial: 48, wonDeals: 6, wonAmount: 14400, currency: "USD" },
    placements: [{ name: "Facebook", spend: 2290 }, { name: "Instagram", spend: 1410 }],
  };
}

export function sampleDrafts(): AdDrafts {
  return {
    mode: "development",
    createdAt: new Date().toISOString(),
    drafts: [
      { angle: "Time back", primaryText: "Month-end used to eat our Fridays. Example Co sends the reminders, matches the payments and tells you who still owes what.", headline: "Get your Fridays back", description: "Set up in an afternoon", claimsUsed: ["Sends payment reminders automatically"], unapproved: [] },
      { angle: "Paid faster", primaryText: "Clients pay late when nobody chases them. Example Co chases politely, on schedule, every time.", headline: "Get paid without chasing", description: "Free 14-day trial", claimsUsed: ["Free 14-day trial"], unapproved: [] },
    ],
  };
}
