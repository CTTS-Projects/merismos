import { sameSite } from "./url-safety.ts";

/**
 * Picks the few pages that describe a business best: home, pricing,
 * customers, product, about. Keeps reading cheap and focused.
 */

const PRIORITY: [RegExp, number][] = [
  [/(^|\/)(pricing|plans|packages)(\/|$)/, 10],
  [/(customer|case-stud|stories|testimonial|success|results|clients|work|portfolio)/, 9],
  [/(product|platform|features|solution|how-it-works|services|offer|what-we-do)/, 8],
  [/(^|\/)(about|company|team|why|mission)(\/|$|-)/, 7],
  [/(security|trust|integrations|partners|industries|use-cases)/, 5],
];

const SKIP =
  /(\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|mp3|xml|json|css|js)$)|(^|\/)(login|log-in|signin|sign-in|signup|sign-up|register|account|cart|checkout|privacy|terms|legal|cookie|cookies|gdpr|imprint|sitemap|wp-admin|wp-content|feed|tag|author|search)(\/|$)/;

export function selectPages(home: URL, candidates: string[], max = 7): string[] {
  const homeKey = key(home);
  const seen = new Set<string>([homeKey]);
  const scored: { url: string; score: number }[] = [];

  for (const candidate of candidates) {
    let url: URL;
    try {
      url = new URL(candidate, home);
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    if (!sameSite(url.hostname, home.hostname)) continue;
    url.hash = "";
    url.search = "";
    const id = key(url);
    if (seen.has(id)) continue;
    seen.add(id);

    const path = url.pathname.toLowerCase().replace(/\/+$/, "");
    if (!path || SKIP.test(path)) continue;
    // Skip non-English locale copies such as /fr/ or /de-de/.
    if (/^\/[a-z]{2}(-[a-z]{2})?(\/|$)/.test(path) && !/^\/en(-[a-z]{2})?(\/|$)/.test(path)) continue;

    const depth = path.split("/").filter(Boolean).length;
    if (/(^|\/)(blog|news|press|articles|resources|docs|help|support|careers|jobs)\//.test(`${path}/`) && depth > 1) continue;

    const priority = PRIORITY.find(([pattern]) => pattern.test(path))?.[1] ?? 0;
    if (priority === 0 && depth > 1) continue;
    scored.push({ url: url.toString(), score: priority * 2 - depth });
  }

  scored.sort((a, b) => b.score - a.score);
  return [home.toString(), ...scored.slice(0, Math.max(0, max - 1)).map((item) => item.url)];
}

function key(url: URL): string {
  return `${url.hostname.toLowerCase().replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "") || "/"}`;
}
