import type { RunMeta } from "./types.ts";

/**
 * Page fixes for AI search: the parts that don't need the AI. Choosing pages,
 * checking what the AI wrote against the approved facts, and building the
 * schema markup. Pure, so it can be tested.
 */

export type FixPage = { url: string; title: string; text: string };
export type FixFact = { statement: string; url: string | null };

export type PageFix = {
  url: string;
  title: string;
  /** The buyer question this page should answer. */
  question: string;
  /** The first two sentences: a direct answer, from approved facts only. */
  opening: string;
  /** Numbers to show: from approved facts, or "Publish: …" for one the business should add. */
  numbers: string[];
  author: string;
  other: string;
  /** The approved facts the opening rests on (their statements). */
  facts: string[];
  /** True when the opening rests on at least one approved fact. */
  backed: boolean;
};

export type FaqItem = { question: string; answer: string; facts: string[] };

export type AiFixesBody = {
  company: string;
  domain: string;
  pages: PageFix[];
  faq: FaqItem[];
  /** Ready to paste into the page's <head>. */
  schema: string;
  /** What the fixes were built from, in plain words. */
  basedOn: string[];
};

export type AiFixesResult = RunMeta & AiFixesBody;

export const MAX_FIX_PAGES = 10;

/** Pages worth fixing: real pages, one per address, the home page first, at most ten. */
export function choosePages(pages: FixPage[], domain: string | null): FixPage[] {
  const seen = new Set<string>();
  const usable = pages.filter((page) => {
    if (!/^https?:\/\//.test(page.url)) return false;
    const key = page.url.replace(/[#?].*$/, "").replace(/\/$/, "").toLowerCase();
    if (seen.has(key) || page.text.trim().length < 200) return false;
    seen.add(key);
    return true;
  });
  const isHome = (url: string) => {
    try {
      const parsed = new URL(url);
      return (parsed.pathname === "/" || parsed.pathname === "") && (!domain || parsed.hostname.replace(/^www\./, "") === domain.replace(/^www\./, ""));
    } catch {
      return false;
    }
  };
  return [...usable.filter((page) => isHome(page.url)), ...usable.filter((page) => !isHome(page.url))].slice(0, MAX_FIX_PAGES);
}

/** Fact numbers the AI cited, kept only when they exist, as the facts' statements. */
export function citedFacts(numbers: number[], facts: FixFact[]): string[] {
  return [...new Set(numbers.filter((number) => Number.isInteger(number) && number >= 1 && number <= facts.length))].map((number) => facts[number - 1].statement);
}

/** Organization plus, when there are backed answers, FAQPage: JSON-LD in script tags, ready to paste. */
export function schemaMarkup(input: { company: string; domain: string; description: string | null; faq: FaqItem[] }): string {
  const organization: Record<string, unknown> = { "@context": "https://schema.org", "@type": "Organization", name: input.company };
  if (input.domain) organization.url = `https://${input.domain.replace(/^https?:\/\//, "").replace(/\/$/, "")}/`;
  if (input.description) organization.description = input.description;
  const blocks = [organization];
  if (input.faq.length) {
    blocks.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: input.faq.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })),
    });
  }
  // "</" can't appear inside the script tag, whatever the text says.
  return blocks.map((block) => `<script type="application/ld+json">\n${JSON.stringify(block, null, 2).replace(/<\//g, "<\\/")}\n</script>`).join("\n");
}
