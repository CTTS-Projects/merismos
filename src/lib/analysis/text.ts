/**
 * Small, dependency-free helpers for turning web pages into plain text,
 * honouring robots.txt, and checking that a quote really appears on a page.
 */

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", copy: "©", reg: "®", trade: "™",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

export function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? decodeEntities(match[1]).replace(/\s+/g, " ").trim() || null : null;
}

export function extractLinks(html: string): string[] {
  const links: string[] = [];
  const pattern = /<a\s[^>]*href\s*=\s*["']([^"'#][^"']*)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html)) !== null) links.push(decodeEntities(match[1]));
  return links;
}

/** Readable text from HTML, dropping scripts, styles, navigation and footers. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|header|form)\b[\s\S]*?<\/\1>/gi, " ")
      // Cookie and consent banners aren't part of what a business says about itself.
      .replace(/<(div|section|aside|dialog)\b[^>]*(cookie|consent|gdpr)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/tr)\b[^>]*>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "\n• ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Markdown from a crawler, minus link targets and images, so quotes match cleanly. */
export function cleanMarkdown(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// --------------------------------------------------------------------------
// robots.txt
// --------------------------------------------------------------------------

export type RobotsRules = { allow: string[]; disallow: string[] };

/** Rules that apply to every crawler ("User-agent: *"). */
export function parseRobots(body: string): RobotsRules {
  const rules: RobotsRules = { allow: [], disallow: [] };
  let applies = false;
  let lastWasAgent = false;
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const [field, ...rest] = line.split(":");
    const name = field.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (name === "user-agent") {
      if (!lastWasAgent) applies = false;
      if (value === "*") applies = true;
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies) continue;
    if (name === "disallow" && value) rules.disallow.push(value);
    if (name === "allow" && value) rules.allow.push(value);
  }
  return rules;
}

/** Longest matching rule wins; ties go to Allow. Supports * and $ wildcards. */
export function isPathAllowed(path: string, rules: RobotsRules): boolean {
  const match = (pattern: string) => {
    const anchored = pattern.endsWith("$");
    const body = (anchored ? pattern.slice(0, -1) : pattern)
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*");
    return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
  };
  const longest = (patterns: string[]) => patterns.filter(match).reduce((max, p) => Math.max(max, p.length), -1);
  const allow = longest(rules.allow);
  const disallow = longest(rules.disallow);
  return disallow === -1 || allow >= disallow;
}

// --------------------------------------------------------------------------
// Quote verification
// --------------------------------------------------------------------------

/** Lowercase letters and digits only, single-spaced: tolerant of punctuation and formatting. */
export function normalizeForMatch(text: string): string {
  return cleanMarkdown(text)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export type PageText = { url: string; text: string };

/**
 * Checks that a quote appears word-for-word on a page (ignoring punctuation
 * and case). Tries the cited page first, then every page read.
 * Very short quotes never count as evidence.
 */
export function findQuote(quote: string, pages: PageText[], citedUrl?: string): { verified: boolean; url: string | null } {
  const needle = normalizeForMatch(quote);
  if (needle.length < 12 || needle.split(" ").length < 3) return { verified: false, url: null };
  const ordered = [...pages.filter((page) => page.url === citedUrl), ...pages.filter((page) => page.url !== citedUrl)];
  for (const page of ordered) {
    if (normalizeForMatch(page.text).includes(needle)) return { verified: true, url: page.url };
  }
  return { verified: false, url: null };
}
