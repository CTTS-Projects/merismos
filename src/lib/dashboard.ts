import { decideCampaigns, type Decision } from "./ads/decisions.ts";
import type { AdsCheck, DailyPoint } from "./ads/types.ts";

/**
 * Turns every connected ad platform into what Home shows: one daily series,
 * one row per platform, and every campaign decision in one list. Pure, so it
 * can be tested and shared by the example screens.
 */

export const PLATFORM_LABELS: Record<string, string> = { meta: "Facebook & Instagram", google: "Google Ads", tiktok: "TikTok", x: "X", linkedin: "LinkedIn", microsoft: "Microsoft Ads" };

/** Leads on Facebook, conversions everywhere else. */
export function resultWords(platform: string): { one: string; many: string } {
  return platform === "meta" ? { one: "lead", many: "leads" } : { one: "conversion", many: "conversions" };
}

export type Combined = {
  currency: string;
  points: DailyPoint[];
  spend: number;
  results: number;
  /** Platforms left out because they report in another currency. */
  leftOut: string[];
  platforms: { platform: string; label: string; spend: number; results: number; costPerResult: number | null }[];
};

/** Adds up the platforms that share the main currency (the one with the most spend). */
export function combine(checks: AdsCheck[]): Combined | null {
  if (checks.length === 0) return null;
  const main = [...checks].sort((a, b) => b.summary.spend - a.summary.spend)[0];
  const same = checks.filter((check) => check.currency === main.currency);
  const byDate = new Map<string, DailyPoint>();
  for (const check of same) {
    for (const point of check.daily ?? []) {
      const current = byDate.get(point.date) ?? { date: point.date, spend: 0, results: 0 };
      byDate.set(point.date, { date: point.date, spend: current.spend + point.spend, results: current.results + point.results });
    }
  }
  const points = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((point) => ({ ...point, spend: Math.round(point.spend * 100) / 100 }));
  const resultsOf = (check: AdsCheck) => check.summary.leads + check.summary.purchases;
  return {
    currency: main.currency,
    points,
    spend: same.reduce((sum, check) => sum + check.summary.spend, 0),
    results: same.reduce((sum, check) => sum + resultsOf(check), 0),
    leftOut: checks.filter((check) => check.currency !== main.currency).map((check) => PLATFORM_LABELS[check.platform] ?? check.platform),
    platforms: same
      .map((check) => ({ platform: check.platform, label: PLATFORM_LABELS[check.platform] ?? check.platform, spend: check.summary.spend, results: resultsOf(check), costPerResult: resultsOf(check) > 0 ? check.summary.spend / resultsOf(check) : null }))
      .sort((a, b) => b.spend - a.spend),
  };
}

/** The last 7 days against the 7 before. Null when there isn't two weeks of data. */
export function weekChange(points: DailyPoint[], key: "spend" | "results"): number | null {
  if (points.length < 14) return null;
  const sum = (slice: DailyPoint[]) => slice.reduce((total, point) => total + point[key], 0);
  const recent = sum(points.slice(-7));
  const before = sum(points.slice(-14, -7));
  if (before === 0) return recent === 0 ? 0 : null;
  return (recent - before) / before;
}

export type PlatformDecision = Decision & { platform: string; platformLabel: string; currency: string };

export function allDecisions(checks: AdsCheck[], money: (currency: string) => (amount: number) => string): PlatformDecision[] {
  return checks.flatMap((check) =>
    decideCampaigns(check.campaigns, money(check.currency), resultWords(check.platform)).map((decision) => ({
      ...decision,
      platform: check.platform,
      platformLabel: PLATFORM_LABELS[check.platform] ?? check.platform,
      currency: check.currency,
    })),
  );
}
