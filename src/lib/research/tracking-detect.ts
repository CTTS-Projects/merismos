import type { TagCategory, TagFinding, TrackingIssue } from "./types.ts";

/**
 * Finds analytics, ad, consent and CRM tags in a page's HTML. Pure, so it can
 * be tested without a network. Tags that Tag Manager injects later aren't in
 * the raw HTML; the caller says so in the result.
 */

type TagRule = {
  id: string;
  label: string;
  category: TagCategory;
  /** Any match means the tag is present. */
  present: RegExp[];
  /** Global regex whose first capture group (or whole match) is the tag's ID. */
  ids?: RegExp;
  /** Global regex counted to spot the same tag being loaded twice. */
  loads?: RegExp;
};

const RULES: TagRule[] = [
  {
    id: "gtm",
    label: "Google Tag Manager",
    category: "tag-manager",
    present: [/\/gtm\.js\?id=GTM-/i, /googletagmanager\.com\/ns\.html\?id=GTM-/i],
    ids: /\/gtm\.js\?id=(GTM-[A-Z0-9]{4,10})/g,
    loads: /\/gtm\.js\?id=(GTM-[A-Z0-9]{4,10})/g,
  },
  {
    id: "ga4",
    label: "Google Analytics 4",
    category: "analytics",
    present: [/gtag\/js\?id=G-[A-Z0-9]{4,12}/i, /gtag\(\s*['"]config['"]\s*,\s*['"]G-[A-Z0-9]{4,12}/i],
    ids: /\b(G-[A-Z0-9]{6,12})\b/g,
    loads: /gtag\/js\?id=(G-[A-Z0-9]{4,12})/g,
  },
  {
    id: "google-ads",
    label: "Google Ads tag",
    category: "ads",
    present: [/gtag\/js\?id=AW-\d+/i, /['"]AW-\d{6,12}/],
    ids: /\b(AW-\d{6,12})\b/g,
  },
  {
    id: "meta",
    label: "Meta Pixel",
    category: "ads",
    present: [/connect\.facebook\.net\/[^"'\s]*\/fbevents\.js/i, /fbq\(\s*['"]init['"]/i],
    ids: /fbq\(\s*['"]init['"]\s*,\s*['"](\d{8,20})['"]/g,
    loads: /fbq\(\s*['"]init['"]\s*,\s*['"](\d{8,20})['"]/g,
  },
  {
    id: "linkedin",
    label: "LinkedIn Insight Tag",
    category: "ads",
    present: [/snap\.licdn\.com\/li\.lms-analytics\/insight(\.min)?\.js/i, /_linkedin_partner_id/i],
    ids: /_linkedin_partner_id\s*=\s*["']?(\d{4,12})/g,
  },
  {
    id: "tiktok",
    label: "TikTok Pixel",
    category: "ads",
    present: [/analytics\.tiktok\.com\/i18n\/pixel\/events\.js/i, /ttq\.load\(/i],
    ids: /ttq\.load\(\s*['"]([A-Z0-9]{8,30})['"]/g,
    loads: /ttq\.load\(\s*['"]([A-Z0-9]{8,30})['"]/g,
  },
  {
    id: "x",
    label: "X Pixel",
    category: "ads",
    present: [/static\.ads-twitter\.com\/uwt\.js/i, /twq\(\s*['"](config|init)['"]/i],
    ids: /twq\(\s*['"](?:config|init)['"]\s*,\s*['"]([a-z0-9]{4,12})['"]/gi,
  },
  {
    id: "microsoft",
    label: "Microsoft Ads UET",
    category: "ads",
    present: [/bat\.bing\.com\/bat\.js/i],
    ids: /\bti\s*:\s*["']?(\d{5,12})/g,
  },
  {
    id: "reddit",
    label: "Reddit Pixel",
    category: "ads",
    present: [/redditstatic\.com\/ads\/pixel\.js/i, /rdt\(\s*['"]init['"]/i],
    ids: /rdt\(\s*['"]init['"]\s*,\s*['"]([a-z0-9_-]{6,40})['"]/gi,
  },
  {
    id: "hubspot",
    label: "HubSpot tracking",
    category: "crm",
    present: [/js(?:-eu1|-na1)?\.hs-scripts\.com\/\d+\.js/i, /js\.hsforms\.net/i],
    ids: /hs-scripts\.com\/(\d+)\.js/g,
  },
  { id: "posthog", label: "PostHog", category: "product", present: [/posthog\.init\(/i, /[a-z]+\.i\.posthog\.com/i, /posthog-js/i] },
  { id: "segment", label: "Segment", category: "analytics", present: [/cdn\.segment\.com\/analytics\.js/i] },
  { id: "plausible", label: "Plausible", category: "analytics", present: [/plausible\.io\/js\//i] },
  { id: "consent-mode", label: "Google consent mode", category: "consent", present: [/gtag\(\s*['"]consent['"]\s*,\s*['"]default['"]/i] },
  { id: "onetrust", label: "OneTrust", category: "consent", present: [/cdn\.cookielaw\.org/i, /otSDKStub/i] },
  { id: "cookiebot", label: "Cookiebot", category: "consent", present: [/consent\.cookiebot\.com/i] },
  { id: "cookieyes", label: "CookieYes", category: "consent", present: [/cdn-cookieyes\.com/i] },
  { id: "usercentrics", label: "Usercentrics", category: "consent", present: [/usercentrics\.eu/i, /app\.usercentrics/i] },
  { id: "termly", label: "Termly", category: "consent", present: [/app\.termly\.io/i] },
  { id: "osano", label: "Osano", category: "consent", present: [/cmp\.osano\.com/i] },
  { id: "iubenda", label: "iubenda", category: "consent", present: [/iubenda\.com\/cs/i] },
  { id: "didomi", label: "Didomi", category: "consent", present: [/sdk\.privacy-center\.org/i] },
];

const ANALYTICS = new Set(["ga4", "gtm", "segment", "plausible", "posthog", "hubspot"]);

export type PageScan = { url: string; html: string };

export type Detection = {
  tags: TagFinding[];
  serverSide: boolean;
  duplicates: { label: string; id: string; loads: number }[];
};

/** Detects tags across the given pages; IDs and load counts are per page, then merged. */
export function detectTags(pages: PageScan[]): Detection {
  const found = new Map<string, TagFinding>();
  const duplicates: Detection["duplicates"] = [];
  let serverSide = false;

  for (const page of pages) {
    const html = page.html;
    for (const rule of RULES) {
      if (!rule.present.some((pattern) => pattern.test(html))) continue;
      const ids = rule.ids ? uniqueMatches(html, rule.ids) : [];
      const finding = found.get(rule.id) ?? { id: rule.id, label: rule.label, category: rule.category, ids: [], loads: 0 };
      finding.ids = [...new Set([...finding.ids, ...ids])];
      finding.loads = Math.max(finding.loads, 1);
      if (rule.loads) {
        const counts = countMatches(html, rule.loads);
        for (const [id, loads] of counts) {
          finding.loads = Math.max(finding.loads, loads);
          if (loads > 1 && !duplicates.some((item) => item.id === id)) duplicates.push({ label: rule.label, id, loads });
        }
      }
      found.set(rule.id, finding);
    }

    // Tag Manager served from the site's own domain (or Stape) means server-side tagging.
    const host = hostOf(page.url);
    for (const match of html.matchAll(/src=["']([^"']*\/gtm\.js\?id=GTM-[A-Z0-9]+)[^"']*["']/gi)) {
      const src = match[1];
      if (/stape\.(io|net)/i.test(src) || (src.startsWith("http") && !/googletagmanager\.com/i.test(src) && host && hostOf(src)?.endsWith(rootOf(host)))) {
        serverSide = true;
      }
    }
    if (/stape\.(io|net)/i.test(html)) serverSide = true;
  }

  return { tags: [...found.values()].sort(byCategory), serverSide, duplicates };
}

/** Plain-language checks and issues from a detection. */
export function assessTracking(detection: Detection): { checks: { label: string; ok: boolean; detail: string }[]; issues: TrackingIssue[] } {
  const has = (id: string) => detection.tags.some((tag) => tag.id === id);
  const adTags = detection.tags.filter((tag) => tag.category === "ads");
  const consent = detection.tags.filter((tag) => tag.category === "consent");
  const analytics = detection.tags.filter((tag) => ANALYTICS.has(tag.id));
  const issues: TrackingIssue[] = [];

  for (const duplicate of detection.duplicates) {
    issues.push({
      severity: "high",
      title: `${duplicate.label} loads ${duplicate.loads} times`,
      detail: `${duplicate.id} is set up ${duplicate.loads} times on one page, so each visit or conversion can be counted more than once. Ad platforms then learn from inflated numbers. Remove the extra copy.`,
    });
  }
  if (analytics.length === 0) {
    issues.push({
      severity: "high",
      title: "No analytics found",
      detail: "No Google Analytics, Tag Manager, Segment, Plausible, PostHog or HubSpot tracking on the pages checked. Nothing can be measured until one is installed.",
    });
  }
  if (adTags.length > 0 && consent.length === 0) {
    issues.push({
      severity: "medium",
      title: "Ad tags without a consent banner",
      detail: `${adTags.map((tag) => tag.label).join(", ")} ${adTags.length === 1 ? "runs" : "run"} with no consent tool or Google consent mode detected. Visitors in the EU and UK must agree first. If your banner loads through Tag Manager it won't show here.`,
    });
  }
  if (adTags.length === 0) {
    issues.push({
      severity: has("gtm") ? "low" : "medium",
      title: "No ad-platform tags on the page",
      detail: has("gtm")
        ? "No Google Ads, Meta, LinkedIn, TikTok or X tags in the page itself. They may be inside Tag Manager, which this check can't see into."
        : "If you run ads, none of the platforms can see conversions from this site, so they can't optimise for them.",
    });
  }
  if (has("ga4") && has("gtm")) {
    issues.push({
      severity: "low",
      title: "Analytics set up in two places",
      detail: "GA4 is on the page directly and Tag Manager is also present. If GA4 is configured inside Tag Manager too, page views are counted twice. Check that it's only in one place.",
    });
  }
  if (!detection.serverSide) {
    issues.push({
      severity: "low",
      title: "Conversions only sent from the browser",
      detail: "Ad blockers and browser privacy limits drop some browser events. Sending conversions from the server as well, with the same event ID, fixes this (planned for Phase 4).",
    });
  }

  const checks = [
    { label: "Visitor tracking is installed", ok: analytics.length > 0, detail: analytics.map((tag) => tag.label).join(", ") || "None found" },
    { label: "Ad platforms can see your sign-ups", ok: adTags.length > 0, detail: adTags.map((tag) => tag.label).join(", ") || "No ad tags in the page" },
    { label: "Cookie consent banner", ok: consent.length > 0, detail: consent.map((tag) => tag.label).join(", ") || "No consent tool detected" },
    { label: "Nothing is counted twice", ok: detection.duplicates.length === 0, detail: detection.duplicates.length ? `${detection.duplicates.length} duplicate${detection.duplicates.length === 1 ? "" : "s"}` : "No duplicates" },
    { label: "Backup tracking from your server (optional)", ok: detection.serverSide, detail: detection.serverSide ? "Set up" : "Not set up yet" },
  ];

  const order = { high: 0, medium: 1, low: 2 } as const;
  return { checks, issues: issues.sort((a, b) => order[a.severity] - order[b.severity]) };
}

function uniqueMatches(html: string, pattern: RegExp): string[] {
  const values = new Set<string>();
  for (const match of html.matchAll(pattern)) values.add(match[1] ?? match[0]);
  return [...values].slice(0, 6);
}

function countMatches(html: string, pattern: RegExp): Map<string, number> {
  const counts = new Map<string, number>();
  for (const match of html.matchAll(pattern)) {
    const id = match[1] ?? match[0];
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function rootOf(host: string): string {
  return host.split(".").slice(-2).join(".");
}

const CATEGORY_ORDER: TagCategory[] = ["tag-manager", "analytics", "ads", "consent", "crm", "product"];
function byCategory(a: TagFinding, b: TagFinding): number {
  return CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
}
