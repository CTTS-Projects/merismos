/**
 * SEO pages: one page per row of the owner's own data. The quality gate keeps
 * out rows (and written pages) that would just be the same page with a word
 * swapped, which Google treats as spam. Pure, so tested.
 */

export const SEO_LIMITS = { rows: 100, columns: 15, cell: 400, pattern: 120, csvBytes: 200_000, minDetails: 3, minUnique: 2, minWords: 300, maxSimilarity: 0.5, watchDays: 60 };

export type SeoRow = { key: string; values: Record<string, string> };

export type SeoContent = {
  title: string;
  meta: string;
  h1: string;
  intro: string;
  sections: { heading: string; body: string }[];
  faq: { q: string; a: string }[];
  cta: string;
  facts: string[];
  /** Facts the AI leaned on that aren't approved. Shown, not blocking. */
  unapproved?: string[];
};

const squash = (text: unknown) => (typeof text === "string" ? text.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").replace(/[ \t]+/g, " ").trim() : "");

/** Reads pasted spreadsheet text (tabs) or a CSV file (commas, quotes). */
export function parseTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const firstLine = clean.split("\n", 1)[0] ?? "";
  const delimiter = firstLine.includes("\t") ? "\t" : firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((cells) => cells.map((value) => value.trim())).filter((cells) => cells.some(Boolean));
}

/** The placeholders in a title pattern, e.g. "Invoice reminders for {industry}" → ["industry"]. */
export function placeholders(pattern: string): string[] {
  return [...new Set([...pattern.matchAll(/\{([^{}]{1,60})\}/g)].map((match) => match[1].trim().toLowerCase()))];
}

export function fillPattern(pattern: string, values: Record<string, string>): { title: string; missing: string[] } {
  const lower = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.toLowerCase(), value]));
  const missing: string[] = [];
  const title = pattern.replace(/\{([^{}]{1,60})\}/g, (_, name: string) => {
    const value = lower[name.trim().toLowerCase()]?.trim();
    if (!value) missing.push(name.trim());
    return value ?? "";
  });
  return { title: title.replace(/\s+/g, " ").trim(), missing };
}

export function slugify(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}

export type TableCheck = { columns: string[]; rows: SeoRow[] } | { error: string };

/** Turns the pasted table into rows, using the pattern's placeholders as the page's name. */
export function readRows(text: string, pattern: string): TableCheck {
  if (text.length > SEO_LIMITS.csvBytes) return { error: "That's too much data. Keep it under 100 rows." };
  const names = placeholders(pattern);
  if (names.length === 0) return { error: "Put a column name in curly brackets in the page title, e.g. “Invoice reminders for {industry}”." };
  const table = parseTable(text);
  if (table.length < 2) return { error: "Paste a header row and at least one row of data." };
  const header = table[0].map((name) => squash(name).slice(0, 60));
  if (header.length > SEO_LIMITS.columns) return { error: `Keep it to ${SEO_LIMITS.columns} columns or fewer.` };
  if (header.some((name) => !name)) return { error: "Every column needs a name in the first row." };
  const lowered = header.map((name) => name.toLowerCase());
  if (new Set(lowered).size !== lowered.length) return { error: "Two columns have the same name." };
  const unknown = names.filter((name) => !lowered.includes(name));
  if (unknown.length) return { error: `The title uses {${unknown[0]}}, but there's no column called “${unknown[0]}”.` };
  if (table.length - 1 > SEO_LIMITS.rows) return { error: `Keep it to ${SEO_LIMITS.rows} rows or fewer. Start with the rows that matter most.` };
  const rows = table.slice(1).map((cells) => {
    const values = Object.fromEntries(header.map((name, index) => [name, squash(cells[index] ?? "").slice(0, SEO_LIMITS.cell)]));
    return { key: fillPattern(pattern, values).title, values };
  });
  return { columns: header, rows };
}

export type RowVerdict = { key: string; slug: string; title: string; ok: boolean; reasons: string[] };

const same = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * The gate before writing. A row needs its own details (at least 3 besides
 * the ones in the title), and must differ from every earlier row in at least
 * 2 of them; otherwise the page would be a copy with the name swapped.
 */
export function gateRows(rows: SeoRow[], pattern: string): RowVerdict[] {
  const inTitle = new Set(placeholders(pattern));
  const slugs = new Map<string, string>();
  const seen: { title: string; values: Record<string, string> }[] = [];
  return rows.map((row) => {
    const { title, missing } = fillPattern(pattern, row.values);
    const slug = slugify(title);
    const reasons: string[] = [];
    if (missing.length) reasons.push(`No ${missing.join(" or ")} for the title.`);
    else if (!slug) reasons.push("The title has no letters or numbers to make an address from.");
    else if (slugs.has(slug)) reasons.push(`Same page address as “${slugs.get(slug)}”.`);
    else slugs.set(slug, title);
    const details = Object.keys(row.values).filter((column) => !inTitle.has(column.toLowerCase()) && row.values[column]?.trim());
    if (details.length < SEO_LIMITS.minDetails) reasons.push(`Only ${details.length} detail${details.length === 1 ? "" : "s"} of its own; a page needs at least ${SEO_LIMITS.minDetails}.`);
    else {
      const copy = seen.find((earlier) => details.filter((column) => same(row.values[column]) !== same(earlier.values[column] ?? "")).length < SEO_LIMITS.minUnique);
      if (copy) reasons.push(`Its details are almost the same as “${copy.title}”: the page would be a copy with the name swapped.`);
    }
    seen.push({ title, values: row.values });
    return { key: row.key, slug, title, ok: reasons.length === 0, reasons };
  });
}

/** Cleans what the AI wrote into a page; null when it isn't usable. */
export function cleanContent(raw: { title?: unknown; meta?: unknown; h1?: unknown; intro?: unknown; sections?: unknown; faq?: unknown; cta?: unknown; facts?: unknown }): SeoContent | null {
  const cut = (value: unknown, max: number) => {
    const text = squash(value);
    if (text.length <= max) return text;
    const space = text.lastIndexOf(" ", max);
    return text.slice(0, space > max * 0.6 ? space : max).replace(/[\s,;:–—-]+$/, "");
  };
  const paragraphs = (value: unknown, max: number) => (typeof value === "string" ? value.split(/\n{2,}/).map((part) => cut(part, max)).filter(Boolean).join("\n\n") : "");
  const sections = (Array.isArray(raw.sections) ? raw.sections : [])
    .map((section: { heading?: unknown; body?: unknown }) => ({ heading: cut(section?.heading, 90), body: paragraphs(section?.body, 1500) }))
    .filter((section) => section.heading && section.body)
    .slice(0, 6);
  const faq = (Array.isArray(raw.faq) ? raw.faq : [])
    .map((item: { q?: unknown; a?: unknown }) => ({ q: cut(item?.q, 150), a: cut(item?.a, 600) }))
    .filter((item) => item.q && item.a)
    .slice(0, 5);
  const content: SeoContent = {
    title: cut(raw.title, 70),
    meta: cut(raw.meta, 160),
    h1: cut(raw.h1, 100),
    intro: paragraphs(raw.intro, 800),
    sections,
    faq,
    cta: cut(raw.cta, 200),
    facts: (Array.isArray(raw.facts) ? raw.facts : []).map((fact) => squash(fact)).filter(Boolean).slice(0, 8),
  };
  return content.title && content.h1 && content.intro && sections.length >= 2 ? content : null;
}

export function pageText(content: SeoContent): string {
  return [content.h1, content.intro, ...content.sections.flatMap((section) => [section.heading, section.body]), ...content.faq.flatMap((item) => [item.q, item.a]), content.cta].join("\n");
}

export const wordCount = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

function shingles(text: string, size = 5): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const set = new Set<string>();
  for (let i = 0; i + size <= words.length; i++) set.add(words.slice(i, i + size).join(" "));
  return set;
}

/** How much two pages share, 0 to 1 (Jaccard on 5-word runs). */
export function similarity(a: string, b: string): number {
  const left = shingles(a);
  const right = shingles(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const item of left) if (right.has(item)) shared++;
  return shared / (left.size + right.size - shared);
}

/** The details of this row that show up in the page. */
export function detailsUsed(content: SeoContent, row: SeoRow, pattern: string): number {
  const inTitle = new Set(placeholders(pattern));
  const text = pageText(content).toLowerCase();
  const digits = text.replace(/[^0-9.]/g, " ");
  return Object.entries(row.values).filter(([column, value]) => {
    if (inTitle.has(column.toLowerCase()) || value.trim().length < 2) return false;
    const lower = value.toLowerCase().trim();
    if (text.includes(lower)) return true;
    // Numbers written differently ("1,200" vs "1200").
    const number = lower.replace(/[^0-9.]/g, "");
    return number.length >= 2 && /^[0-9.]+$/.test(number) && digits.split(/\s+/).includes(number);
  }).length;
}

/** The gate after writing. Returns why a page can't be used, or null. */
export function gatePage(content: SeoContent, row: SeoRow, pattern: string, others: { title: string; text: string }[]): string | null {
  const text = pageText(content);
  const words = wordCount(text);
  if (words < SEO_LIMITS.minWords) return `Too short (${words} words). Write it again.`;
  if (detailsUsed(content, row, pattern) < SEO_LIMITS.minUnique) return "It doesn't use this row's own details. Write it again.";
  for (const other of others) {
    if (similarity(text, other.text) >= SEO_LIMITS.maxSimilarity) return `Too close to “${other.title}”. Write it again.`;
  }
  return null;
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paragraphsHtml = (text: string) => text.split(/\n{2,}/).filter(Boolean).map((part) => `<p>${escapeHtml(part)}</p>`).join("\n");

/** The page body for a CMS: everything under the page's own title. */
export function bodyHtml(content: SeoContent): string {
  return [
    paragraphsHtml(content.intro),
    ...content.sections.map((section) => `<h2>${escapeHtml(section.heading)}</h2>\n${paragraphsHtml(section.body)}`),
    content.faq.length ? `<h2>Questions</h2>\n${content.faq.map((item) => `<h3>${escapeHtml(item.q)}</h3>\n<p>${escapeHtml(item.a)}</p>`).join("\n")}` : "",
    content.cta ? `<p><strong>${escapeHtml(content.cta)}</strong></p>` : "",
  ].filter(Boolean).join("\n");
}

/** FAQ markup for the page, built here rather than by the AI, so it's always valid. */
export function faqSchema(content: SeoContent): string {
  if (!content.faq.length) return "";
  const data = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: content.faq.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

/** Where a page will live: the base address plus its slug. */
export function pageUrl(baseUrl: string, slug: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${slug}`;
}

/** A base address the owner typed, made consistent; null when it isn't https. */
export function cleanBaseUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}/`.slice(0, 300);
  } catch {
    return null;
  }
}

/** A spreadsheet cell, safe from formulas when opened in Excel or Sheets. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function exportCsv(pages: { slug: string; content: SeoContent }[], baseUrl: string | null): string {
  const header = ["slug", "url", "title", "meta_description", "h1", "body_html", "faq_schema"];
  const lines = pages.map(({ slug, content }) => [slug, baseUrl ? pageUrl(baseUrl, slug) : "", content.title, content.meta, content.h1, bodyHtml(content), faqSchema(content)].map(csvCell).join(","));
  return "\uFEFF" + [header.join(","), ...lines].join("\r\n") + "\r\n";
}

export function sitemapXml(urls: string[], lastmod: string): string {
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${escape(url)}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n")}\n</urlset>\n`;
}

// --- Search Console watch --------------------------------------------------

export type WatchRow = { keys: string[]; clicks: number; impressions: number; position: number };
export type PageWatch = { impressions: number; clicks: number; position: number | null; firstSeen: string | null; lastSeen: string | null };

/** The part of a page address that identifies it, ignoring http/https, www and a trailing slash. */
export function urlKey(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/** What Search Console filters on: the base address without https:// and www. */
export function watchFilter(baseUrl: string): string {
  return urlKey(baseUrl);
}

/** Adds up Search Console's rows (grouped by page and date) for each of the set's pages. */
export function summariseWatch(rows: WatchRow[], baseUrl: string, slugs: string[]): Record<string, PageWatch> {
  const bySlug = new Map(slugs.map((slug) => [urlKey(pageUrl(baseUrl, slug)), slug]));
  const out: Record<string, PageWatch & { weighted: number }> = {};
  for (const row of rows) {
    const [page, date] = row.keys;
    const slug = page ? bySlug.get(urlKey(page)) : undefined;
    if (!slug || !date || !(row.impressions > 0)) continue;
    const item = (out[slug] ??= { impressions: 0, clicks: 0, position: null, firstSeen: null, lastSeen: null, weighted: 0 });
    item.impressions += Math.round(row.impressions);
    item.clicks += Math.round(row.clicks);
    item.weighted += row.position * row.impressions;
    if (!item.firstSeen || date < item.firstSeen) item.firstSeen = date;
    if (!item.lastSeen || date > item.lastSeen) item.lastSeen = date;
  }
  return Object.fromEntries(Object.entries(out).map(([slug, { weighted, ...item }]) => [slug, { ...item, position: item.impressions ? Math.round((weighted / item.impressions) * 10) / 10 : null }]));
}

export type WatchState = "unpublished" | "waiting" | "showing" | "not-showing" | "dropped";

export const WATCH_LABELS: Record<WatchState, string> = {
  unpublished: "Not live yet",
  waiting: "Waiting for Google",
  showing: "In Google",
  "not-showing": "Not in Google after 2 weeks",
  dropped: "Google dropped it",
};

const DAY = 86_400_000;

/**
 * Where a page stands in Google. Search Console runs 2–3 days behind, so a
 * page counts as dropped when it hasn't been seen for 10 days after showing.
 */
export function watchState(page: { firstSeen: string | null; lastSeen: string | null }, publishedAt: string | null, now: Date): WatchState {
  if (!publishedAt) return "unpublished";
  if (!page.firstSeen) return now.getTime() - Date.parse(publishedAt) < 14 * DAY ? "waiting" : "not-showing";
  return page.lastSeen && now.getTime() - Date.parse(`${page.lastSeen}T00:00:00Z`) > 10 * DAY ? "dropped" : "showing";
}

/** Whether a published set is still inside its 60-day watch. */
export function stillWatching(publishedAt: string | null, now: Date): boolean {
  return Boolean(publishedAt) && now.getTime() - Date.parse(publishedAt as string) <= (SEO_LIMITS.watchDays + 3) * DAY;
}

/** Dates for the Search Console query: from the day before publishing (at most 70 days back) to today. */
export function watchRange(publishedAt: string, now: Date): { startDate: string; endDate: string } {
  const start = Math.max(Date.parse(publishedAt) - DAY, now.getTime() - 70 * DAY);
  return { startDate: new Date(start).toISOString().slice(0, 10), endDate: now.toISOString().slice(0, 10) };
}

/**
 * The Search Console property that covers an address: a Domain property
 * (sc-domain:example.com) covers every host under it; a URL-prefix property
 * only addresses that start with it. The most specific one wins.
 */
export function siteFor(baseUrl: string, sites: { id: string; active: boolean }[]): string | null {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const matches = sites.filter((site) => {
    if (!site.active) return false;
    if (site.id.startsWith("sc-domain:")) {
      const domain = site.id.slice("sc-domain:".length).toLowerCase();
      return host === domain || host.endsWith(`.${domain}`);
    }
    return baseUrl.toLowerCase().startsWith(site.id.toLowerCase());
  });
  // URL-prefix properties are more specific than Domain ones, and longer prefixes more than shorter.
  return matches.sort((a, b) => Number(a.id.startsWith("sc-domain:")) - Number(b.id.startsWith("sc-domain:")) || b.id.length - a.id.length)[0]?.id ?? null;
}
