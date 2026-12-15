import * as z from "zod/v4";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { generate, type Usage } from "@/lib/ai";
import { cleanContent, placeholders, type SeoContent, type SeoRow } from "./rules.ts";

/**
 * Writes SEO pages, a few rows per AI call. Each page is built on its own
 * row's details; claims about the business come only from approved facts.
 */

const PagesSchema = z.object({
  pages: z.array(
    z.object({
      key: z.string().describe("The row's page name, copied exactly from the input"),
      title: z.string().describe("Title for search results, under 60 characters, matching what people search"),
      meta: z.string().describe("Meta description, 120 to 155 characters"),
      h1: z.string().describe("The page heading"),
      intro: z.string().describe("Two or three sentences that answer the searcher's question straight away, using this row's details"),
      sections: z.array(z.object({ heading: z.string(), body: z.string().describe("80 to 160 words, built on this row's details") })).describe("3 to 5 sections"),
      faq: z.array(z.object({ q: z.string(), a: z.string().describe("One to three sentences") })).describe("2 to 4 questions people searching this ask"),
      cta: z.string().describe("One sentence inviting the reader to the next step"),
      facts: z.array(z.string()).describe("The exact approved fact statements this page relies on, copied word for word"),
    }),
  ),
});

export type SeoContext = { company: string; summary: string; buyer: string; approvedClaims: string[]; neverClaim: string[]; pattern: string };

const SYSTEM = `You write web pages that answer a specific search well, one page per row of the business's own data. Each page must be genuinely useful to someone searching its title: lead with what is specific to its row and use the row's details accurately throughout. Never invent any other numbers, prices, statistics, places, customers, reviews or quotes. About the business itself, state only approved facts; anything else is phrased as the reader's problem or a question, never a promise. 400 to 700 words a page. Each page must read differently from the others, not the same text with the name swapped. Plain, specific English. No hype words such as "revolutionary", "seamless", "unlock" or "game-changing".`;

export async function writeSeoPages(context: SeoContext, rows: SeoRow[]): Promise<{ pages: Map<string, SeoContent>; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const inTitle = new Set(placeholders(context.pattern));
  const prompt = `Business: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}
Page title pattern: ${context.pattern}

Approved facts about the business (the only ones you may state):
${list(context.approvedClaims, "- (none approved yet: say nothing factual about the business)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Write one page for each of these rows. Use each row's own details; they are the reason the page exists.

${rows
  .map((row, index) => `Row ${index + 1}: ${row.key}\n${Object.entries(row.values).filter(([column, value]) => value && !inTitle.has(column.toLowerCase())).map(([column, value]) => `- ${column}: ${value}`).join("\n")}`)
  .join("\n\n")}`;

  const { data, usage } = await generate({ schema: PagesSchema, name: "seo_pages", system: SYSTEM, prompt, effort: "medium", maxTokens: 2200 * rows.length + 800 });
  const pages = new Map<string, SeoContent>();
  const byKey = new Map(rows.map((row) => [row.key.toLowerCase().trim(), row.key]));
  data.pages.forEach((raw, index) => {
    const key = byKey.get(raw.key.toLowerCase().trim()) ?? rows[index]?.key;
    if (!key || pages.has(key)) return;
    const content = cleanContent(raw);
    if (!content) return;
    const unapproved = unapprovedClaims(content.facts, context.approvedClaims);
    pages.set(key, { ...content, facts: content.facts.filter((fact) => !unapproved.includes(fact)), unapproved });
  });
  return { pages, usage };
}

export function addUsage(a: Usage | null, b: Usage): Usage {
  if (!a) return b;
  return { model: b.model, inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, searches: a.searches + b.searches, costUsd: Math.round((a.costUsd + b.costUsd) * 10000) / 10000 };
}
