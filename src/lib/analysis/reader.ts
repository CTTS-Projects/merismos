import { firecrawlKey } from "../env.ts";
import { selectPages } from "./page-select.ts";
import { cleanMarkdown, extractLinks, extractTitle, htmlToText, isPathAllowed, parseRobots, type RobotsRules } from "./text.ts";
import { assertPublicHost } from "./url-safety.ts";

/**
 * Reads the handful of pages that describe a business.
 * Uses Firecrawl when FIRECRAWL_API_KEY is set (handles JavaScript-heavy
 * sites); otherwise a careful built-in reader that respects robots.txt and
 * refuses anything that isn't a public website.
 */

export type ReadPage = { url: string; title: string; text: string };
export type ReadResult = { reader: "firecrawl" | "basic"; pages: ReadPage[]; note?: string };

export class ReaderError extends Error {}

const MAX_PAGES = 7;
const MAX_PAGE_CHARS = 12_000;
const MAX_TOTAL_CHARS = 60_000;
export const USER_AGENT = "Mozilla/5.0 (compatible; MerismosBot/0.1; business website analysis)";

export async function readWebsite(home: URL, onProgress?: (message: string) => void, maxPages = MAX_PAGES): Promise<ReadResult> {
  await assertPublicHost(home.hostname).catch(() => {
    throw new ReaderError("That address doesn't resolve to a public website. Check the spelling.");
  });

  const key = firecrawlKey();
  if (key) {
    try {
      const pages = await readWithFirecrawl(home, key, onProgress, maxPages);
      if (pages.length > 0) return { reader: "firecrawl", pages: budget(pages) };
    } catch (error) {
      if (error instanceof ReaderError && !error.message.startsWith("Firecrawl")) throw error;
      const reason = error instanceof Error ? error.message : "Firecrawl failed";
      onProgress?.("Firecrawl unavailable, using the built-in reader");
      const basic = await readBasic(home, onProgress, maxPages);
      return { ...basic, note: reason };
    }
  }
  return readBasic(home, onProgress, maxPages);
}

// --------------------------------------------------------------------------
// Firecrawl
// --------------------------------------------------------------------------

async function firecrawl<T>(path: "map" | "scrape", body: object, key: string, timeoutMs: number): Promise<T> {
  const response = await fetch(`https://api.firecrawl.dev/v2/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (response.status === 401) throw new ReaderError("Firecrawl rejected the API key. Check FIRECRAWL_API_KEY.");
  if (response.status === 402) throw new ReaderError("Firecrawl is out of credits. Top up or wait for the monthly reset.");
  if (response.status === 429) throw new ReaderError("Firecrawl rate limit reached. Try again in a minute.");
  if (!response.ok) throw new ReaderError(`Firecrawl couldn't read the page (HTTP ${response.status}).`);
  return (await response.json()) as T;
}

type MapResponse = { success?: boolean; links?: (string | { url?: string })[] };
type ScrapeResponse = {
  success?: boolean;
  data?: { markdown?: string; metadata?: { title?: string | string[]; url?: string; sourceURL?: string; statusCode?: number } };
};

async function readWithFirecrawl(home: URL, key: string, onProgress: ((message: string) => void) | undefined, maxPages: number): Promise<ReadPage[]> {
  onProgress?.("Mapping the site");
  let candidates: string[] = [];
  try {
    const map = await firecrawl<MapResponse>("map", { url: home.toString(), limit: 300, includeSubdomains: false }, key, 30_000);
    candidates = (map.links ?? []).map((link) => (typeof link === "string" ? link : link.url ?? "")).filter(Boolean);
  } catch (error) {
    if (error instanceof ReaderError && /API key|credits/.test(error.message)) throw error;
    // A failed map isn't fatal: read the home page alone.
  }

  const targets = selectPages(home, candidates, maxPages);
  onProgress?.(`Reading ${targets.length} page${targets.length === 1 ? "" : "s"}`);

  const pages = await mapLimit(targets, 4, async (url): Promise<ReadPage | null> => {
    try {
      const result = await firecrawl<ScrapeResponse>(
        "scrape",
        { url, formats: ["markdown"], onlyMainContent: true, blockAds: true, timeout: 30_000 },
        key,
        45_000,
      );
      const markdown = result.data?.markdown ?? "";
      const status = result.data?.metadata?.statusCode ?? 200;
      if (status >= 400 || markdown.trim().length < 80) return null;
      const rawTitle = result.data?.metadata?.title;
      const title = (Array.isArray(rawTitle) ? rawTitle[0] : rawTitle) ?? new URL(url).pathname;
      return { url: result.data?.metadata?.url ?? url, title, text: cleanMarkdown(markdown) };
    } catch (error) {
      if (url === targets[0]) throw error;
      return null;
    }
  });

  return pages.filter((page): page is ReadPage => page !== null);
}

// --------------------------------------------------------------------------
// Built-in reader
// --------------------------------------------------------------------------

async function readBasic(home: URL, onProgress: ((message: string) => void) | undefined, maxPages: number): Promise<ReadResult> {
  const robots = await loadRobots(home);
  if (!isPathAllowed(home.pathname || "/", robots)) {
    throw new ReaderError("This site's robots.txt asks crawlers not to read it, so Merismos won't.");
  }

  onProgress?.("Reading the home page");
  const homePage = await fetchPage(home);
  if (!homePage) throw new ReaderError("The website didn't return a readable page. Check the address and try again.");

  const finalHome = new URL(homePage.url);
  const homeText = htmlToText(homePage.html);
  if (homeText.length < 200) {
    throw new ReaderError(
      "This site builds its pages with JavaScript, which the built-in reader can't see. Add a Firecrawl key to read it.",
    );
  }

  const targets = selectPages(finalHome, extractLinks(homePage.html), maxPages)
    .slice(1)
    .filter((url) => isPathAllowed(new URL(url).pathname, robots));
  onProgress?.(`Reading ${targets.length + 1} pages`);

  const others = await mapLimit(targets, 3, async (url): Promise<ReadPage | null> => {
    const page = await fetchPage(new URL(url)).catch(() => null);
    if (!page) return null;
    const text = htmlToText(page.html);
    return text.length < 200 ? null : { url: page.url, title: extractTitle(page.html) ?? new URL(url).pathname, text };
  });

  const pages: ReadPage[] = [
    { url: homePage.url, title: extractTitle(homePage.html) ?? finalHome.hostname, text: homeText },
    ...others.filter((page): page is ReadPage => page !== null),
  ];
  return { reader: "basic", pages: budget(pages) };
}

async function loadRobots(home: URL): Promise<RobotsRules> {
  try {
    const response = await safeFetch(new URL("/robots.txt", home), "text/plain");
    if (!response || !response.ok) return { allow: [], disallow: [] };
    return parseRobots((await response.text()).slice(0, 200_000));
  } catch {
    return { allow: [], disallow: [] };
  }
}

async function fetchPage(url: URL): Promise<{ url: string; html: string } | null> {
  const response = await safeFetch(url, "text/html,application/xhtml+xml");
  if (!response || !response.ok) return null;
  if (!(response.headers.get("content-type") ?? "").includes("html")) return null;
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > 5_000_000) return null;
  const html = (await response.text()).slice(0, 3_000_000);
  return { url: response.url || url.toString(), html };
}

/** Follows up to four redirects by hand, checking every hop is a public host. */
export async function safeFetch(start: URL, accept: string, options?: { signal?: AbortSignal; allowUrl?: (url: URL) => boolean }): Promise<Response | null> {
  let url = start;
  for (let hop = 0; hop < 5; hop += 1) {
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (options?.allowUrl && !options.allowUrl(url)) return null;
    await assertPublicHost(url.hostname);
    const response = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": USER_AGENT, Accept: accept },
      signal: options?.signal ?? AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) return null;
      url = new URL(location, url);
      continue;
    }
    Object.defineProperty(response, "url", { value: url.toString() });
    return response;
  }
  return null;
}

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

/** Caps each page and the total so a single analysis stays cheap. */
function budget(pages: ReadPage[]): ReadPage[] {
  let remaining = MAX_TOTAL_CHARS;
  const kept: ReadPage[] = [];
  for (const page of pages) {
    if (remaining <= 500) break;
    const text = page.text.slice(0, Math.min(MAX_PAGE_CHARS, remaining));
    remaining -= text.length;
    kept.push({ ...page, title: page.title.slice(0, 200), text });
  }
  return kept;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await fn(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
