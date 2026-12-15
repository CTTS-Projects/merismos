import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import { pickAds, toLibraryAd, type CompetitorAds, type CompetitorAdsResult, type LibraryAd } from "./competitor-ads-rules.ts";

export type { CompetitorAdsResult } from "./competitor-ads-rules.ts";

/**
 * Competitors' live ads on Facebook and Instagram, from Meta's Ad Library,
 * read with the business's own Meta connection. For everyday ads Meta only
 * lists ads shown in the EU and UK, so some competitors will show none.
 */

const LIBRARY = "https://graph.facebook.com/v27.0/ads_archive";
// Never ad_snapshot_url: Meta puts the caller's access token in it.
const FIELDS = "id,page_name,ad_creative_bodies,ad_creative_link_titles,ad_creative_link_descriptions,ad_delivery_start_time,publisher_platforms";

export class AdLibraryError extends Error {}

async function search(token: string, name: string): Promise<LibraryAd[]> {
  const params = new URLSearchParams({
    search_terms: name.slice(0, 100),
    search_type: "KEYWORD_EXACT_PHRASE",
    ad_type: "ALL",
    ad_active_status: "ACTIVE",
    ad_reached_countries: "['ALL']",
    fields: FIELDS,
    limit: "60",
    access_token: token,
  });
  let response: Response;
  try {
    response = await fetch(`${LIBRARY}?${params}`, { signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new AdLibraryError("Couldn't reach Meta's Ad Library.");
  }
  const data = (await response.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; error?: { message?: string; code?: number } };
  if (!response.ok || data.error) {
    const code = data.error?.code;
    if (code === 190) throw new AdLibraryError("Your Facebook connection has expired. Reconnect it on Ads.");
    if (code === 613 || code === 4 || code === 17) throw new AdLibraryError("Meta's Ad Library is busy. Try again in an hour.");
    if (code === 10 || code === 200 || /permission|confirm|identity/i.test(data.error?.message ?? "")) {
      throw new AdLibraryError("Meta needs you to confirm your identity before reading the Ad Library: go to facebook.com/ID, then try again.");
    }
    throw new AdLibraryError(`Meta's Ad Library said: ${(data.error?.message ?? `HTTP ${response.status}`).replace(/access_token=[^&\s]+/g, "access_token=…").slice(0, 160)}`);
  }
  return (data.data ?? []).map(toLibraryAd).filter((ad): ad is LibraryAd => ad !== null);
}

/** Up to 6 competitors, one after another (the Ad Library has a tight rate limit). */
export async function findCompetitorAds(token: string, names: string[], now = new Date()): Promise<CompetitorAds[]> {
  const results: CompetitorAds[] = [];
  for (const name of names.slice(0, 6)) {
    try {
      const ads = pickAds(await search(token, name), name, now);
      results.push({ name, page: ads[0]?.pageName ?? null, ads });
    } catch (error) {
      if (error instanceof AdLibraryError && /confirm your identity|expired|busy/.test(error.message)) throw error;
      results.push({ name, page: null, ads: [], error: error instanceof Error ? error.message : "Couldn't read their ads." });
    }
  }
  return results;
}

const ThemeSchema = z.object({
  competitors: z
    .array(
      z.object({
        name: z.string(),
        saying: z.string().describe("One or two sentences: what their ads promise and how they say it"),
        longest: z.string().describe("The message of their longest-running ad, in a few words, or empty"),
      }),
    )
    .describe("One entry per competitor that has ads"),
  gaps: z.array(z.string()).describe("Two to four things none of them say that this business could own, each one sentence, only from its approved facts"),
});

export async function readCompetitorAds(found: CompetitorAds[], you: { company: string; approvedClaims: string[] }): Promise<{ themes: CompetitorAdsResult["themes"]; gaps: string[]; usage: Usage | undefined }> {
  const withAds = found.filter((competitor) => competitor.ads.length);
  if (withAds.length === 0) return { themes: [], gaps: [], usage: undefined };
  const prompt = [
    `Business: ${you.company}`,
    "Its approved facts:",
    ...(you.approvedClaims.length ? you.approvedClaims.map((claim) => `- ${claim}`) : ["- (none approved yet)"]),
    "",
    "Competitors' live ads (longest-running first; ads that keep running usually work):",
    ...withAds.flatMap((competitor) => [
      `## ${competitor.name}`,
      ...competitor.ads.map((ad) => `- running ${ad.days ?? "?"} days: ${[ad.titles[0], ad.bodies[0], ad.descriptions[0]].filter(Boolean).join(" | ").slice(0, 500)}`),
    ]),
  ].join("\n");
  const { data, usage } = await generate({
    schema: ThemeSchema,
    name: "competitor_ads",
    system: "You read competitors' ads for a small business owner. Plain words, specific, no hype. Never suggest copying a competitor. Gaps must rest on the business's approved facts.",
    prompt,
    effort: "low",
    maxTokens: 1500,
  });
  const names = new Set(withAds.map((competitor) => competitor.name.toLowerCase()));
  return {
    themes: data.competitors.filter((item) => names.has(item.name.toLowerCase())).map((item) => ({ competitor: item.name, saying: item.saying.trim(), longest: item.longest.trim() || null })),
    gaps: data.gaps.map((gap) => gap.trim()).filter(Boolean).slice(0, 4),
    usage,
  };
}
