import type { RunMeta } from "./types.ts";

/**
 * Competitors' live ads from Meta's Ad Library: matching ads to the right
 * advertiser, and picking the ones worth reading. Pure, so tested.
 */

export type LibraryAd = {
  id: string;
  pageName: string;
  bodies: string[];
  titles: string[];
  descriptions: string[];
  startedAt: string | null;
  platforms: string[];
  /** The public Ad Library page for this ad. (Meta's own snapshot link carries the access token, so it's never kept.) */
  libraryUrl: string;
};

export type CompetitorAds = {
  name: string;
  /** The advertiser name as Meta shows it, when found. */
  page: string | null;
  ads: (LibraryAd & { days: number | null })[];
  error?: string;
};

export type CompetitorAdsResult = RunMeta & {
  competitors: CompetitorAds[];
  /** What the AI read in them; empty when no ads were found. */
  themes: { competitor: string; saying: string; longest: string | null }[];
  gaps: string[];
  checkedAt: string;
};

const normal = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(ltd|limited|inc|llc|gmbh|plc|co|the|official)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");

/** Whether an advertiser's page name is the competitor (not just an ad that mentions them). */
export function isSameAdvertiser(pageName: string, competitor: string): boolean {
  const page = normal(pageName);
  const name = normal(competitor);
  if (!page || !name || name.length < 3) return false;
  return page === name || (page.startsWith(name) && page.length - name.length <= 12) || (name.startsWith(page) && page.length >= 4);
}

/** Days an ad has been running, from its start date. */
export function daysRunning(startedAt: string | null, now: Date): number | null {
  if (!startedAt) return null;
  const started = Date.parse(startedAt);
  return Number.isFinite(started) ? Math.max(0, Math.floor((now.getTime() - started) / 86_400_000)) : null;
}

/**
 * The competitor's own ads, longest-running first (ads that keep running are
 * usually the ones that work), one per distinct text, at most `max`.
 */
export function pickAds(ads: LibraryAd[], competitor: string, now: Date, max = 8): CompetitorAds["ads"] {
  const own = ads.filter((ad) => isSameAdvertiser(ad.pageName, competitor));
  const seen = new Set<string>();
  const unique = own.filter((ad) => {
    const key = normal(`${ad.bodies[0] ?? ""}${ad.titles[0] ?? ""}`).slice(0, 200);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique
    .map((ad) => ({ ...ad, days: daysRunning(ad.startedAt, now) }))
    .sort((a, b) => (b.days ?? -1) - (a.days ?? -1))
    .slice(0, max);
}

/** Reads one ad from the Ad Library's answer. */
export function toLibraryAd(raw: Record<string, unknown>): LibraryAd | null {
  const list = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim().slice(0, 600)) : []);
  if (typeof raw.id !== "string" || typeof raw.page_name !== "string") return null;
  return {
    id: raw.id,
    pageName: raw.page_name,
    bodies: list(raw.ad_creative_bodies).slice(0, 3),
    titles: list(raw.ad_creative_link_titles).slice(0, 3),
    descriptions: list(raw.ad_creative_link_descriptions).slice(0, 3),
    startedAt: typeof raw.ad_delivery_start_time === "string" ? raw.ad_delivery_start_time : null,
    platforms: list(raw.publisher_platforms),
    libraryUrl: `https://www.facebook.com/ads/library/?id=${encodeURIComponent(raw.id)}`,
  };
}
