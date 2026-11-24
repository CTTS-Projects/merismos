import type { Campaign } from "./types.ts";

/**
 * One clear decision per campaign: keep it, pause it, revise its ads, give
 * it more money, or wait for more data. Each decision carries the numbers
 * behind it, compared with the account's own averages, so nothing rests on
 * outside benchmarks. Pure, so it can be tested without an ad account.
 */

export type Verdict = "pause" | "revise" | "scale" | "keep" | "wait" | "off";

export type DecisionAction =
  | { type: "pause" }
  | { type: "budget"; from: number; to: number }
  | { type: "revise"; problem: string }
  | { type: "resume" };

export type Decision = {
  campaignId: string;
  campaignName: string;
  verdict: Verdict;
  /** One plain sentence: the decision and the main reason. */
  headline: string;
  /** Two to four short reasons, each with its number and what it's compared with. */
  reasons: string[];
  action?: DecisionAction;
  metrics: { spend: number; results: number; costPerResult: number | null; clickRate: number | null; shareOfSpend: number; frequency: number };
};

export const VERDICT_LABELS: Record<Verdict, string> = {
  pause: "Pause",
  revise: "Revise",
  scale: "Give it more",
  keep: "Keep going",
  wait: "Too early",
  off: "Paused",
};

// The order decisions are shown in: what costs money first.
const ORDER: Record<Verdict, number> = { pause: 0, revise: 1, scale: 2, keep: 3, wait: 4, off: 5 };

// Objectives (or bidding) where no results means the campaign isn't working.
const RESULT_OBJECTIVES = /LEAD|SALES|CONVERSION|PRODUCT_CATALOG/i;

function roundBudget(value: number): number {
  return value >= 20 ? Math.round(value) : Math.round(value * 100) / 100;
}

const pct = (value: number) => `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;

export function decideCampaigns(
  campaigns: Campaign[],
  money: (amount: number) => string,
  words: { one: string; many: string } = { one: "lead", many: "leads" },
): Decision[] {
  const totalSpend = campaigns.reduce((sum, c) => sum + c.spend, 0);
  const resultCampaigns = campaigns.filter((c) => RESULT_OBJECTIVES.test(c.objective) && c.spend > 0);
  const resultSpend = resultCampaigns.reduce((sum, c) => sum + c.spend, 0);
  const resultCount = resultCampaigns.reduce((sum, c) => sum + c.leads + c.purchases, 0);
  const averageCost = resultCount > 0 ? resultSpend / resultCount : null;
  const impressions = campaigns.reduce((sum, c) => sum + c.impressions, 0);
  const clicks = campaigns.reduce((sum, c) => sum + c.clicks, 0);
  const averageClickRate = impressions > 0 ? clicks / impressions : null;

  const decisions = campaigns
    .filter((c) => c.spend > 0 || c.effectiveStatus === "ACTIVE")
    .map((c): Decision => {
      const results = c.leads + c.purchases;
      const costPerResult = results > 0 ? c.spend / results : null;
      const clickRate = c.impressions > 0 ? c.clicks / c.impressions : null;
      const shareOfSpend = totalSpend > 0 ? c.spend / totalSpend : 0;
      const metrics = { spend: c.spend, results, costPerResult, clickRate, shareOfSpend, frequency: c.frequency };
      const base = { campaignId: c.id, campaignName: c.name, metrics };
      const wantsResults = RESULT_OBJECTIVES.test(c.objective);
      const running = c.effectiveStatus === "ACTIVE";
      const spendLine = `${money(c.spend)} spent in 30 days, ${pct(shareOfSpend)} of all your ad money.`;
      const costLine = costPerResult !== null && averageCost !== null
        ? `${money(costPerResult)} per ${words.one}, against your average of ${money(averageCost)}.`
        : costPerResult !== null ? `${money(costPerResult)} per ${words.one}.` : null;
      const clickLine = clickRate !== null && averageClickRate !== null && c.impressions >= 1000
        ? `${pct(clickRate)} of people who saw it clicked, against ${pct(averageClickRate)} across your campaigns.`
        : null;
      const reasons = (...lines: (string | null | false)[]) => lines.filter((line): line is string => Boolean(line)).slice(0, 4);

      if (!running) {
        const goodBefore = costPerResult !== null && averageCost !== null && costPerResult <= averageCost && results >= 3;
        return {
          ...base,
          verdict: "off",
          headline: goodBefore ? `Paused, but it got ${words.many} cheaply. Worth turning back on.` : "Paused. Leave it off unless you have new ads for it.",
          reasons: reasons(c.spend > 0 && spendLine, results > 0 ? `${results} ${results === 1 ? words.one : words.many} before it was paused.` : null, costLine),
          action: goodBefore && c.status === "PAUSED" ? { type: "resume" } : undefined,
        };
      }

      if (c.impressions < 1000 && shareOfSpend < 0.05) {
        return {
          ...base,
          verdict: "wait",
          headline: "Too early to judge. Leave it a few more days.",
          reasons: reasons(`Only ${c.impressions.toLocaleString("en-US")} people have seen it so far.`, c.spend > 0 && spendLine, "Judging a campaign on this little data usually means pausing a good one by mistake."),
        };
      }

      // Spending real money with nothing to show for it.
      if (wantsResults && results === 0 && (averageCost ? c.spend >= 2 * averageCost && shareOfSpend >= 0.08 : shareOfSpend >= 0.15)) {
        return {
          ...base,
          verdict: "pause",
          headline: `Pause it: ${money(c.spend)} spent and not one ${words.one}.`,
          reasons: reasons(spendLine, averageCost ? `Your other campaigns get a ${words.one} for about ${money(averageCost)}, so this has had the money for ${Math.floor(c.spend / averageCost)} of them.` : null, clickLine, "Pausing stops the spend straight away; the money can go to what works."),
          action: { type: "pause" },
        };
      }

      if (costPerResult !== null && averageCost !== null && costPerResult > 3 * averageCost && shareOfSpend >= 0.1) {
        return {
          ...base,
          verdict: "pause",
          headline: `Pause it: each ${words.one} costs ${(costPerResult / averageCost).toFixed(1)} times your average.`,
          reasons: reasons(costLine, spendLine, clickLine),
          action: { type: "pause" },
        };
      }

      // Working, but the ads themselves are the problem: tired, ignored or pricey.
      const tired = c.frequency > 4;
      const ignored = clickRate !== null && averageClickRate !== null && c.impressions >= 5000 && clickRate < 0.5 * averageClickRate;
      const pricey = costPerResult !== null && averageCost !== null && costPerResult > 1.5 * averageCost && shareOfSpend >= 0.08;
      if (tired || ignored || pricey) {
        const problem = tired
          ? `people have seen it ${c.frequency.toFixed(1)} times on average and stop noticing it`
          : ignored
            ? `only ${pct(clickRate!)} of people click, about half your usual rate`
            : `each ${words.one} costs ${money(costPerResult!)}, well above your average of ${money(averageCost!)}`;
        return {
          ...base,
          verdict: "revise",
          headline: `Revise the ads: ${problem}.`,
          reasons: reasons(
            tired && `Each person has seen it ${c.frequency.toFixed(1)} times on average. Past about 4, people stop noticing an ad.`,
            clickLine,
            costLine,
            "The targeting can stay. New wording and a new opening line usually fix this without starting over.",
          ),
          action: { type: "revise", problem },
        };
      }

      if (costPerResult !== null && averageCost !== null && results >= 3 && costPerResult <= 0.7 * averageCost && c.dailyBudget) {
        const to = roundBudget(c.dailyBudget * 1.2);
        return {
          ...base,
          verdict: "scale",
          headline: `Give it more: your cheapest ${words.many}, at ${money(costPerResult)} each.`,
          reasons: reasons(costLine, `${results} ${words.many} in 30 days.`, `A 20% budget increase (${money(c.dailyBudget)} to ${money(to)} a day) usually brings more ${words.many} at a similar cost. Raise it slowly so the platform doesn't reset its learning.`),
          action: { type: "budget", from: c.dailyBudget, to },
        };
      }

      return {
        ...base,
        verdict: "keep",
        headline: costPerResult !== null ? `Keep it running: ${words.many} cost about what you'd expect.` : "Keep it running: nothing is wrong with it.",
        reasons: reasons(costLine, clickLine, spendLine),
      };
    });

  return decisions.sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict] || b.metrics.spend - a.metrics.spend);
}

export function countVerdicts(decisions: Decision[]): Record<Verdict, number> {
  const counts: Record<Verdict, number> = { pause: 0, revise: 0, scale: 0, keep: 0, wait: 0, off: 0 };
  for (const decision of decisions) counts[decision.verdict] += 1;
  return counts;
}
