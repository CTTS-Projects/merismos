import { sampleSizePerVariant } from "../research/planner.ts";

/**
 * Landing pages: the rules that don't need a database or an AI. Addresses,
 * what a version may contain, which version a visitor sees, which ad
 * parameters are kept, and whether an A/B test has a winner. Pure, so tested.
 */

export type VersionKey = "a" | "b";

export type LandingVersion = {
  key: VersionKey;
  /** A few words naming the idea, for the owner only. */
  angle: string;
  headline: string;
  subhead: string;
  points: string[];
  cta: string;
  /** Approved facts this version rests on. */
  facts: string[];
};

export type PageStatus = "draft" | "live" | "paused";

export const LIMITS = { name: 120, angle: 40, headline: 90, subhead: 240, point: 160, points: 4, cta: 32 } as const;

const STOP = new Set(["the", "and", "for", "of", "a", "an", "to", "in", "on", "with", "ltd", "inc", "llc", "limited"]);

/** A short web address part from a name, e.g. "Acme Ltd: invoice reminders" → "acme-invoice-reminders-k3x9". */
export function makeSlug(name: string, suffix: string): string {
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((word) => word && !STOP.has(word));
  let base = "";
  for (const word of words) {
    if ((base ? base.length + 1 : 0) + word.length > 40) break;
    base = base ? `${base}-${word}` : word;
  }
  const tail = suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "page";
  return base ? `${base}-${tail}` : `page-${tail}`;
}

export function isSlug(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(value);
}

/** Tidies one version from the editor. Returns the version, or what's wrong in plain words. */
export function cleanVersion(input: Partial<LandingVersion> & { key: VersionKey }): LandingVersion | string {
  const text = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const version: LandingVersion = {
    key: input.key,
    angle: text(input.angle, LIMITS.angle),
    headline: text(input.headline, LIMITS.headline),
    subhead: text(input.subhead, LIMITS.subhead),
    points: (input.points ?? []).map((point) => text(point, LIMITS.point)).filter(Boolean).slice(0, LIMITS.points),
    cta: text(input.cta, LIMITS.cta),
    facts: (input.facts ?? []).map((fact) => text(fact, 400)).filter(Boolean).slice(0, 12),
  };
  const label = `Version ${version.key.toUpperCase()}`;
  if (version.headline.length < 4) return `${label} needs a headline.`;
  if (!version.cta) return `${label} needs button text.`;
  if (version.points.length === 0) return `${label} needs at least one point.`;
  return version;
}

/**
 * Which version a visitor sees: the winner once one is picked; otherwise the
 * one they saw before; otherwise a fair coin (`random` in [0, 1)).
 */
export function chooseVersion(versions: { key: VersionKey }[], winner: VersionKey | null, remembered: string | undefined, random: number): VersionKey {
  const keys = versions.map((version) => version.key);
  if (keys.length === 0) return "a";
  if (winner && keys.includes(winner)) return winner;
  if (remembered && (keys as string[]).includes(remembered)) return remembered as VersionKey;
  return keys[Math.min(keys.length - 1, Math.floor(random * keys.length))];
}

const SOURCE_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "ttclid", "twclid", "li_fat_id", "msclkid"] as const;

/** The ad and campaign parameters worth keeping with a lead, nothing else. */
export function cleanSource(params: Record<string, string | string[] | undefined>): Record<string, string> {
  const source: Record<string, string> = {};
  for (const key of SOURCE_KEYS) {
    const raw = params[key];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.trim();
    if (value) source[key] = value.slice(0, 150);
  }
  return source;
}

/** Where a lead came from, in a few words. */
export function sourceLabel(source: Record<string, string>): string {
  if (source.fbclid) return "Meta ad";
  if (source.gclid) return "Google ad";
  if (source.ttclid) return "TikTok ad";
  if (source.twclid) return "X ad";
  if (source.li_fat_id) return "LinkedIn ad";
  if (source.msclkid) return "Microsoft ad";
  if (source.utm_source) return [source.utm_source, source.utm_campaign].filter(Boolean).join(" · ");
  return "Direct";
}

export type VersionStats = { views: number; leads: number };

export type AbVerdict = {
  state: "single" | "early" | "winner" | "even";
  leader: VersionKey | null;
  rates: Record<VersionKey, number>;
  /** How much better the leader converts, as a share (0.25 = 25% more). */
  lift: number | null;
  /** How sure, 0 to 1, that the difference isn't chance. */
  confidence: number | null;
  message: string;
};

export const MIN_VIEWS_EACH = 50;
export const MIN_LEADS_TOTAL = 10;

/** Standard normal CDF (Abramowitz and Stegun 7.1.26, error < 1.5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

const percent = (value: number) => `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;

/** Whether version B beats A (or the reverse), with a two-sided two-proportion test at 95%. */
export function compareVersions(a: VersionStats, b: VersionStats | null): AbVerdict {
  const rate = (stats: VersionStats) => (stats.views > 0 ? Math.min(1, stats.leads / stats.views) : 0);
  const rates = { a: rate(a), b: b ? rate(b) : 0 };
  if (!b) return { state: "single", leader: null, rates, lift: null, confidence: null, message: a.views ? `${percent(rates.a)} of visitors left their details.` : "No visitors yet." };

  const needViews = Math.max(0, MIN_VIEWS_EACH - Math.min(a.views, b.views));
  const needLeads = Math.max(0, MIN_LEADS_TOTAL - (a.leads + b.leads));
  if (needViews > 0 || needLeads > 0) {
    const parts = [needViews > 0 ? `${needViews} more visitor${needViews === 1 ? "" : "s"} on each version` : null, needLeads > 0 ? `${needLeads} more lead${needLeads === 1 ? "" : "s"}` : null].filter(Boolean);
    return { state: "early", leader: null, rates, lift: null, confidence: null, message: `Too early to tell. Wait for ${parts.join(" and ")}.` };
  }

  const pooled = (a.leads + b.leads) / (a.views + b.views);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.views + 1 / b.views));
  const leader: VersionKey = rates.b > rates.a ? "b" : "a";
  const lead = rates[leader];
  const trail = rates[leader === "a" ? "b" : "a"];
  const lift = trail > 0 ? lead / trail - 1 : null;
  if (se === 0 || rates.a === rates.b) {
    return { state: "even", leader: null, rates, lift: 0, confidence: 0, message: `No difference so far: both versions turn ${percent(rates.a)} of visitors into leads.` };
  }
  const z = Math.abs(rates.b - rates.a) / se;
  const confidence = 1 - 2 * (1 - normalCdf(z));
  const name = `Version ${leader.toUpperCase()}`;
  if (confidence >= 0.95) {
    return { state: "winner", leader, rates, lift, confidence, message: `${name} gets more leads: ${percent(lead)} of visitors against ${percent(trail)}. That's very unlikely to be chance.` };
  }
  const more = lift && lift > 0.05 ? sampleSizePerVariant(trail, lift) - Math.min(a.views, b.views) : Number.POSITIVE_INFINITY;
  const settle = Number.isFinite(more) && more > 0 ? ` About ${roundUp(more).toLocaleString("en-US")} more visitors on each version would settle it.` : "";
  return { state: "even", leader, rates, lift, confidence, message: `No clear winner yet. ${name} is ahead (${percent(lead)} against ${percent(trail)}), but that could still be chance.${settle}` };
}

function roundUp(value: number): number {
  const step = value > 1000 ? 100 : value > 100 ? 10 : 1;
  return Math.ceil(value / step) * step;
}
