import type { Citation, Engine, VisibilityAnswer, VisibilitySummary } from "./types.ts";

/**
 * Scores AI answers: which brands are named, whether your site is cited, and
 * where competitors show up without you. Pure, so it's tested directly.
 */

export type Brand = { name: string; domain?: string; isYou?: boolean };

/** Brand names a reader would recognise: the name itself and the domain's first label. */
function patternsFor(brand: Brand): RegExp[] {
  const names = new Set<string>();
  if (brand.name.trim()) names.add(brand.name.trim());
  if (brand.domain) {
    const label = brand.domain.replace(/^www\./, "").split(".")[0];
    if (label.length >= 4) names.add(label);
    names.add(brand.domain.replace(/^www\./, ""));
  }
  return [...names].map((name) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(name)}(?=$|[^\\p{L}\\p{N}])`, "iu"));
}

export function mentionedBrands(text: string, brands: Brand[]): string[] {
  return brands.filter((brand) => patternsFor(brand).some((pattern) => pattern.test(text))).map((brand) => brand.name);
}

export function domainOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function citesDomain(citations: Citation[], domain: string): boolean {
  const target = domain.toLowerCase().replace(/^www\./, "");
  return citations.some((citation) => {
    const host = domainOf(citation.url);
    return host !== null && (host === target || host.endsWith(`.${target}`));
  });
}

/** Fills in the mention and citation fields of a raw answer. */
export function scoreAnswer(
  raw: { question: string; engine: Engine; answer: string; citations: Citation[]; error?: string },
  you: Brand & { domain: string },
  competitors: Brand[],
): VisibilityAnswer {
  const all = [{ ...you, isYou: true }, ...competitors];
  const mentioned = raw.error ? [] : mentionedBrands(raw.answer, all);
  return {
    ...raw,
    citations: dedupeCitations(raw.citations),
    mentioned,
    youMentioned: mentioned.includes(you.name),
    youCited: citesDomain(raw.citations, you.domain),
  };
}

export function summarise(answers: VisibilityAnswer[], you: Brand & { domain: string }, competitors: Brand[]): VisibilitySummary {
  const valid = answers.filter((answer) => !answer.error);
  const rate = (list: VisibilityAnswer[], test: (answer: VisibilityAnswer) => boolean) => (list.length ? list.filter(test).length / list.length : 0);
  const engines = [...new Set(valid.map((answer) => answer.engine))];

  const domainCounts = new Map<string, number>();
  for (const answer of valid) {
    for (const host of new Set(answer.citations.map((citation) => domainOf(citation.url)).filter(Boolean) as string[])) {
      domainCounts.set(host, (domainCounts.get(host) ?? 0) + 1);
    }
  }
  const yourDomain = you.domain.replace(/^www\./, "");

  return {
    answers: valid.length,
    mentionRate: rate(valid, (answer) => answer.youMentioned),
    citationRate: rate(valid, (answer) => answer.youCited),
    byEngine: engines.map((engine) => {
      const list = valid.filter((answer) => answer.engine === engine);
      return { engine, answers: list.length, mentionRate: rate(list, (a) => a.youMentioned), citationRate: rate(list, (a) => a.youCited) };
    }),
    brands: [{ name: you.name, isYou: true }, ...competitors.map((brand) => ({ name: brand.name, isYou: false }))]
      .map((brand) => ({ ...brand, mentionRate: rate(valid, (answer) => answer.mentioned.includes(brand.name)) }))
      .sort((a, b) => b.mentionRate - a.mentionRate),
    topDomains: [...domainCounts.entries()]
      .map(([domain, citations]) => ({ domain, citations, isYou: domain === yourDomain || domain.endsWith(`.${yourDomain}`) }))
      .sort((a, b) => b.citations - a.citations)
      .slice(0, 12),
    gaps: valid
      .filter((answer) => !answer.youMentioned && answer.mentioned.length > 0)
      .map((answer) => ({ question: answer.question, engine: answer.engine, competitors: answer.mentioned }))
      .slice(0, 25),
  };
}

function dedupeCitations(citations: Citation[]): Citation[] {
  const seen = new Set<string>();
  return citations.filter((citation) => {
    const key = citation.url.replace(/[#?].*$/, "").replace(/\/$/, "");
    if (!citation.url.startsWith("http") || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
