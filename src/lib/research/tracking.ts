import { safeFetch } from "@/lib/analysis/reader";
import { extractLinks } from "@/lib/analysis/text";
import { assertPublicHost, sameSite } from "@/lib/analysis/url-safety";
import { firecrawlKey } from "@/lib/env";
import { ResearchError } from "./claude.ts";
import { assessTracking, detectTags, type PageScan } from "./tracking-detect.ts";
import type { TrackingResult } from "./types.ts";

/**
 * Tracking check: loads the home page and up to two conversion pages
 * (pricing, demo, contact, sign-up) and looks for tags. With Firecrawl the
 * page is rendered first, so tags injected by scripts show up too.
 */

const CONVERSION_PAGE = /\/(pricing|plans|demo|book-a-demo|book-demo|request-demo|contact|contact-sales|contact-us|get-started|signup|sign-up|start|trial|free-trial)\/?$/i;

export async function checkTracking(home: URL): Promise<Omit<TrackingResult, "mode" | "createdAt" | "saved">> {
  await assertPublicHost(home.hostname).catch(() => {
    throw new ResearchError("That address doesn't resolve to a public website. Check the spelling.");
  });

  const key = firecrawlKey();
  const first = key ? await renderWithFirecrawl(home, key).catch(() => null) : null;
  const reader: TrackingResult["reader"] = first ? "firecrawl" : "basic";
  const homeScan = first ?? (await fetchHtml(home));
  if (!homeScan) throw new ResearchError("Couldn't load that website. Check the address and try again.");

  const extra = extractLinks(homeScan.html)
    .map((href) => {
      try {
        return new URL(href, homeScan.url);
      } catch {
        return null;
      }
    })
    .filter((url): url is URL => url !== null && sameSite(url.hostname, home.hostname) && CONVERSION_PAGE.test(url.pathname))
    .map((url) => `${url.origin}${url.pathname}`)
    .filter((url, index, list) => list.indexOf(url) === index)
    .slice(0, 2);

  const scans: PageScan[] = [homeScan];
  const pagesChecked = [{ url: homeScan.url, ok: true }];
  for (const url of extra) {
    const scan = key ? await renderWithFirecrawl(new URL(url), key).catch(() => null) : await fetchHtml(new URL(url));
    pagesChecked.push({ url, ok: scan !== null });
    if (scan) scans.push(scan);
  }

  const detection = detectTags(scans);
  const { checks, issues } = assessTracking(detection);
  if (reader === "basic") {
    // Without rendering, tags that scripts add after load are invisible, so soften "missing" findings.
    for (const issue of issues) {
      if (issue.title === "No analytics found" || issue.title === "No ad-platform tags on the page") {
        issue.severity = issue.severity === "high" ? "medium" : issue.severity;
        issue.detail += " This quick check reads the page source only; some sites add tags with scripts after the page loads. Add a Firecrawl key to render pages and confirm.";
      }
    }
    if (detection.tags.some((tag) => tag.id === "gtm")) {
      issues.push({
        severity: "low",
        title: "Some tags may be hidden",
        detail: "Tags that Tag Manager adds after the page loads aren't visible to this check. Add a Firecrawl key to render pages first and see them.",
      });
    }
  }
  const order = { high: 0, medium: 1, low: 2 } as const;
  issues.sort((a, b) => order[a.severity] - order[b.severity]);
  return { url: homeScan.url, reader, pagesChecked, tags: detection.tags, checks, issues };
}

async function fetchHtml(url: URL): Promise<PageScan | null> {
  const response = await safeFetch(url, "text/html,application/xhtml+xml").catch(() => null);
  if (!response || !response.ok) return null;
  const html = (await response.text()).slice(0, 2_000_000);
  return { url: response.url || url.toString(), html };
}

async function renderWithFirecrawl(url: URL, key: string): Promise<PageScan | null> {
  const response = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ url: url.toString(), formats: ["rawHtml"], onlyMainContent: false, timeout: 30_000 }),
    signal: AbortSignal.timeout(45_000),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { data?: { rawHtml?: string; metadata?: { url?: string; sourceURL?: string } } };
  const html = data.data?.rawHtml;
  if (!html) return null;
  return { url: data.data?.metadata?.url ?? data.data?.metadata?.sourceURL ?? url.toString(), html };
}
