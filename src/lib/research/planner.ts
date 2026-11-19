/**
 * Test planning maths: how many visitors an A/B test needs, how long that
 * takes, and whether a regional holdout can detect anything at all.
 * Plain functions so they run in the browser and in tests.
 */

/** Inverse of the standard normal CDF (Acklam's approximation, error < 1e-9). */
export function normalQuantile(p: number): number {
  if (p <= 0 || p >= 1) throw new RangeError("p must be between 0 and 1");
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - low) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export type AbInput = {
  /** Current conversion rate, e.g. 0.03 for 3%. */
  baselineRate: number;
  /** Smallest relative improvement worth detecting, e.g. 0.2 for +20%. */
  relativeLift: number;
  /** Visitors (or recipients) per day across all variants. */
  dailyTraffic: number;
  variants?: number;
  confidence?: number;
  power?: number;
  /** Optional cost per visitor (e.g. cost per click) to price the test. */
  costPerVisitor?: number;
};

export type AbPlan = {
  perVariant: number;
  total: number;
  days: number | null;
  cost: number | null;
  expectedRate: number;
  verdict: "ready" | "slow" | "too-small";
  message: string;
};

/** Visitors needed per variant for a two-sided two-proportion test. */
export function sampleSizePerVariant(baselineRate: number, relativeLift: number, confidence = 0.95, power = 0.8): number {
  const p1 = baselineRate;
  const p2 = baselineRate * (1 + relativeLift);
  if (!(p1 > 0 && p1 < 1) || !(p2 > 0 && p2 < 1) || p1 === p2) return Number.POSITIVE_INFINITY;
  const zAlpha = normalQuantile(1 - (1 - confidence) / 2);
  const zBeta = normalQuantile(power);
  const pBar = (p1 + p2) / 2;
  const numerator = zAlpha * Math.sqrt(2 * pBar * (1 - pBar)) + zBeta * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
  return Math.ceil((numerator * numerator) / ((p2 - p1) * (p2 - p1)));
}

export function planAbTest(input: AbInput): AbPlan {
  const variants = Math.max(2, Math.round(input.variants ?? 2));
  const perVariant = sampleSizePerVariant(input.baselineRate, input.relativeLift, input.confidence, input.power);
  const expectedRate = input.baselineRate * (1 + input.relativeLift);
  if (!Number.isFinite(perVariant)) {
    return { perVariant, total: perVariant, days: null, cost: null, expectedRate, verdict: "too-small", message: "Enter a conversion rate between 0% and 100% and a lift that keeps it below 100%." };
  }
  const total = perVariant * variants;
  const days = input.dailyTraffic > 0 ? Math.ceil(total / input.dailyTraffic) : null;
  const cost = input.costPerVisitor && input.costPerVisitor > 0 ? total * input.costPerVisitor : null;

  if (days === null) return { perVariant, total, days, cost, expectedRate, verdict: "slow", message: "Add your daily traffic to see how long the test takes." };
  if (days <= 28) return { perVariant, total, days, cost, expectedRate, verdict: "ready", message: `Runs in about ${days} day${days === 1 ? "" : "s"}. Decide only after it reaches the full sample, not when it first looks good.` };
  if (days <= 56) return { perVariant, total, days, cost, expectedRate, verdict: "slow", message: `Needs about ${Math.ceil(days / 7)} weeks. Workable, but test a bolder change to finish sooner.` };
  return {
    perVariant,
    total,
    days,
    cost,
    expectedRate,
    verdict: "too-small",
    message: `Would need about ${Math.ceil(days / 7)} weeks, too long to trust. Test a bigger change, use an earlier step with more volume (clicks or sign-ups), or send more traffic.`,
  };
}

/** Smallest relative lift detectable with the traffic available in a given number of days. */
export function minimumDetectableLift(baselineRate: number, dailyTraffic: number, days: number, variants = 2, confidence = 0.95, power = 0.8): number | null {
  const available = (dailyTraffic * days) / variants;
  if (!(available > 0)) return null;
  let low = 0.001;
  let high = Math.min(20, (1 - baselineRate) / baselineRate - 1e-6);
  if (sampleSizePerVariant(baselineRate, high, confidence, power) > available) return null;
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    if (sampleSizePerVariant(baselineRate, mid, confidence, power) > available) low = mid;
    else high = mid;
  }
  return high;
}

export type GeoInput = {
  /** Conversions per week across all regions. */
  weeklyConversions: number;
  /** Share of conversions in the regions where ads are switched off, e.g. 0.2. */
  holdoutShare: number;
  weeks: number;
  /** Week-to-week variation in conversions (coefficient of variation), e.g. 0.15. */
  weeklyVariation?: number;
  confidence?: number;
  power?: number;
};

export type GeoPlan = { detectableLift: number; holdoutConversions: number; verdict: "ready" | "slow" | "too-small"; message: string };

/**
 * Rough minimum detectable lift for a regional holdout. Combines counting
 * noise with normal week-to-week swings. Real geo tests use matched-market
 * models; this answers the first question: is it worth running at all?
 */
export function planGeoHoldout(input: GeoInput): GeoPlan {
  const confidence = input.confidence ?? 0.95;
  const power = input.power ?? 0.8;
  const variation = input.weeklyVariation ?? 0.15;
  const holdoutConversions = input.weeklyConversions * input.holdoutShare;
  if (!(holdoutConversions > 0) || !(input.weeks > 0)) {
    return { detectableLift: Number.POSITIVE_INFINITY, holdoutConversions: 0, verdict: "too-small", message: "Enter weekly conversions, a holdout share and a number of weeks." };
  }
  const weeklyNoise = Math.sqrt(variation * variation + 1 / holdoutConversions);
  const z = normalQuantile(1 - (1 - confidence) / 2) + normalQuantile(power);
  const detectableLift = z * weeklyNoise * Math.sqrt(2 / input.weeks);
  const percent = Math.round(detectableLift * 100);
  if (detectableLift <= 0.15) {
    return { detectableLift, holdoutConversions, verdict: "ready", message: `Can detect ads adding about ${percent}% or more. Worth running.` };
  }
  if (detectableLift <= 0.3) {
    return { detectableLift, holdoutConversions, verdict: "slow", message: `Only detects ads adding about ${percent}% or more. Run longer or hold out more regions.` };
  }
  return {
    detectableLift,
    holdoutConversions,
    verdict: "too-small",
    message: `Would only notice an effect of ${percent}% or more, so a typical result would look like nothing happened. You need more conversions before a holdout test is useful.`,
  };
}
