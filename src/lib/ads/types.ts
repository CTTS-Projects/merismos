/** Shapes for the Ads screen. Money is in the account's currency, major units (e.g. dollars). */

export type AdPlatformId = "meta" | "google" | "linkedin" | "tiktok" | "x" | "microsoft";

export type Campaign = {
  id: string;
  name: string;
  status: string;
  effectiveStatus: string;
  objective: string;
  dailyBudget: number | null;
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  purchases: number;
  frequency: number;
};

/** One day of an account: money spent and results counted (leads or conversions). */
export type DailyPoint = { date: string; spend: number; results: number };

export type AdsSummary = {
  spend: number;
  impressions: number;
  clicks: number;
  leads: number;
  purchases: number;
  costPerLead: number | null;
  clickRate: number | null;
};

export type FindingAction = { type: "pause" } | { type: "budget"; from: number; to: number } | { type: "new-ads" };

export type Finding = {
  id: string;
  severity: "high" | "medium" | "good";
  campaignId: string;
  campaignName: string;
  title: string;
  detail: string;
  action?: FindingAction;
};

export type SalesSummary = {
  days: number;
  newContacts: number;
  fromPaidSocial: number;
  wonDeals: number;
  wonAmount: number;
  currency: string;
};

export type AdsCheck = {
  mode: "live" | "development";
  platform: AdPlatformId;
  accountId: string;
  accountName: string;
  currency: string;
  days: number;
  checkedAt: string;
  campaigns: Campaign[];
  summary: AdsSummary;
  findings: Finding[];
  sales: SalesSummary | null;
  salesNote?: string;
  /** Meta only: spend split by app (Facebook, Instagram, …). */
  placements?: { name: string; spend: number }[];
  /** The last 30 days, one point per day, oldest first. Missing if the platform didn't answer. */
  daily?: DailyPoint[];
};

export type AdDraft = {
  angle: string;
  primaryText: string;
  headline: string;
  description: string;
  claimsUsed: string[];
  unapproved: string[];
};

export type AdDrafts = {
  mode: "live" | "development";
  platform?: "meta" | "google" | "tiktok" | "x" | "linkedin" | "microsoft";
  /** Set when these drafts replace one campaign's ads. */
  revise?: { campaignId: string; campaignName: string };
  createdAt: string;
  drafts: AdDraft[];
  usage?: { model: string; costUsd: number };
};
