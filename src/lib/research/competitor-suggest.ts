/** The competitor search: its filters, the request in words, and reading the answer. Pure. */

/** How to narrow the competitor search. Every field is optional. */
export type CompetitorFilters = {
  /** A country, region or city, e.g. "Nigeria" or "London". Empty means anywhere. */
  where?: string;
  /** "similar": about your size; "leaders": the big names; "any". */
  size?: "any" | "similar" | "leaders";
  /** "direct": the same kind of product; "indirect": another way to solve the same problem; "both". */
  kind?: "both" | "direct" | "indirect";
};

export type CompetitorSuggestion = { domain: string; name: string; why: string; kind: "direct" | "indirect" | "" };

/** The search request in words. Exported for tests. */
export function suggestPrompt(company: string, domain: string, summary: string, filters: CompetitorFilters = {}): string {
  const kind = filters.kind === "direct" ? "direct competitors (the same kind of product)" : filters.kind === "indirect" ? "indirect competitors (a different way to solve the same problem for the same buyers)" : "competitors, both direct (the same kind of product) and indirect (a different way to solve the same problem)";
  const size = filters.size === "similar" ? " Prefer companies about the same size as this one, not the biggest names." : filters.size === "leaders" ? " Prefer the best-known leaders in the market." : "";
  const where = filters.where?.trim() ? ` Only companies that sell in ${filters.where.trim()}.` : "";
  return `Find up to eight ${kind} of ${company} (${domain}). ${summary}${size}${where}

Use web search. For each one, write one line in exactly this form:
COMPETITOR: domain.com | Company name | direct or indirect | why they compete, in under 15 words`;
}

/** Reads the COMPETITOR lines (or an older DOMAINS line) from the answer. Exported for tests. */
export function parseSuggestions(text: string, ownDomain: string): CompetitorSuggestion[] {
  const clean = (value: string) => value.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  const own = clean(ownDomain);
  const found: CompetitorSuggestion[] = [];
  for (const match of text.matchAll(/COMPETITOR:\s*([^|\n]+)\|([^|\n]*)\|([^|\n]*)\|([^\n]*)/gi)) {
    const kindText = match[3].trim().toLowerCase();
    found.push({ domain: clean(match[1]), name: match[2].trim(), kind: kindText.startsWith("in") ? "indirect" : kindText.startsWith("di") ? "direct" : "", why: match[4].trim() });
  }
  if (found.length === 0) {
    const line = text.match(/DOMAINS:\s*(.+)/i)?.[1] ?? "";
    for (const item of line.split(/[,\s]+/)) found.push({ domain: clean(item), name: "", kind: "", why: "" });
  }
  const seen = new Set<string>();
  return found
    .filter((item) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(item.domain) && item.domain !== own && !seen.has(item.domain) && seen.add(item.domain))
    .slice(0, 8);
}

