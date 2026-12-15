import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import { choosePages, citedFacts, schemaMarkup, type AiFixesBody, type FaqItem, type FixFact, type FixPage, type PageFix } from "./ai-fixes-rules.ts";

export { choosePages, type AiFixesBody, type AiFixesResult, type FixFact, type FixPage } from "./ai-fixes-rules.ts";

/**
 * Page fixes for AI search. Assistants quote pages that answer a buyer's
 * question in the first lines, show real numbers, and say who wrote them. For
 * each important page this writes what to change, from approved facts only,
 * plus FAQ answers and the schema markup to paste in.
 */

const FixSchema = z.object({
  pages: z
    .array(
      z.object({
        page: z.string().describe("The page's label from the list, e.g. P1"),
        question: z.string().describe("The buyer question this page should answer, as a buyer would type it"),
        opening: z.string().describe("The page's new first two sentences: a direct answer to that question, 40 to 80 words, using only the approved facts"),
        facts: z.array(z.number().int()).describe("The numbers of the approved facts the opening uses, e.g. [1, 4]"),
        numbers: z.array(z.string()).describe("Up to three specific numbers to show on the page, each from an approved fact; or 'Publish: …' naming a number the business should add, never a made-up figure"),
        author: z.string().describe("One sentence: whose name and role to show on the page, and where"),
        other: z.string().describe("One more change that would help, under 25 words"),
      }),
    )
    .describe("One entry per page given, most important first"),
  faq: z
    .array(
      z.object({
        question: z.string().describe("A buyer question, ideally one the business was missing from"),
        answer: z.string().describe("Under 60 words, only from approved facts"),
        facts: z.array(z.number().int()).describe("The numbers of the approved facts used"),
      }),
    )
    .describe("Three to six questions and answers for an FAQ section"),
});

const SYSTEM = `You help a small business get named and quoted by AI assistants such as ChatGPT, Claude, Grok and Perplexity. Assistants quote pages that answer the buyer's question directly in the first lines, show specific numbers, and make clear who wrote them.
For each page given, write what to change. Use only the approved facts given, and cite them by number. Never invent numbers, customers, prices, awards or quotes. Where a page needs a number the business hasn't approved, say which number to publish instead of making one up. Plain words a small business owner understands. No hype words.`;

export type FixInputs = {
  company: string;
  domain: string;
  summary: string | null;
  buyer: string | null;
  facts: FixFact[];
  pages: FixPage[];
  /** Questions where an assistant didn't name the business, with who it named instead. */
  gaps: { question: string; competitors: string[] }[];
  /** Sites the assistants relied on most (not the business's own). */
  citedSites: string[];
};

export function fixesPrompt(inputs: FixInputs, pages: FixPage[]): string {
  const lines = [
    `Business: ${inputs.company}${inputs.domain ? ` (${inputs.domain})` : ""}`,
    inputs.summary ? `What it does: ${inputs.summary}` : "",
    inputs.buyer ? `Who buys: ${inputs.buyer}` : "",
    "",
    "Approved facts (the only things you may state as fact):",
    ...(inputs.facts.length ? inputs.facts.map((fact, index) => `${index + 1}. ${fact.statement}`) : ["(none yet: say which facts to approve instead of stating any)"]),
    "",
  ];
  if (inputs.gaps.length) {
    lines.push("Buyer questions where an AI assistant didn't name the business:");
    for (const gap of inputs.gaps.slice(0, 10)) lines.push(`- ${gap.question}${gap.competitors.length ? ` (named instead: ${gap.competitors.slice(0, 3).join(", ")})` : ""}`);
    lines.push("");
  }
  if (inputs.citedSites.length) lines.push(`Sites the assistants relied on most: ${inputs.citedSites.slice(0, 8).join(", ")}`, "");
  lines.push("Pages:");
  pages.forEach((page, index) => lines.push("", `P${index + 1}: ${page.url} (${page.title || "untitled"})`, page.text.replace(/\s+/g, " ").trim().slice(0, 1800)));
  lines.push("", "Write the fixes for every page, then the FAQ.");
  return lines.filter((line, index, all) => !(line === "" && all[index - 1] === "")).join("\n");
}

export async function writeFixes(inputs: FixInputs): Promise<{ body: AiFixesBody; usage: Usage }> {
  const pages = choosePages(inputs.pages, inputs.domain);
  if (pages.length === 0) throw new Error("NO_PAGES");
  const { data, usage } = await generate({ schema: FixSchema, name: "ai_search_fixes", system: SYSTEM, prompt: fixesPrompt(inputs, pages), effort: "medium", maxTokens: 8000, tooLong: "Try again: the answer was cut off." });

  const fixes: PageFix[] = [];
  for (const item of data.pages) {
    const index = Number(item.page.replace(/[^0-9]/g, "")) - 1;
    const page = pages[index];
    if (!page || fixes.some((fix) => fix.url === page.url)) continue;
    const facts = citedFacts(item.facts, inputs.facts);
    fixes.push({
      url: page.url,
      title: page.title || page.url,
      question: item.question.trim(),
      opening: item.opening.trim(),
      numbers: item.numbers.map((number) => number.trim()).filter(Boolean).slice(0, 3),
      author: item.author.trim(),
      other: item.other.trim(),
      facts,
      backed: facts.length > 0,
    });
  }
  // An FAQ answer goes into the markup only when it rests on an approved fact.
  const faq: FaqItem[] = data.faq
    .map((item) => ({ question: item.question.trim(), answer: item.answer.trim(), facts: citedFacts(item.facts, inputs.facts) }))
    .filter((item) => item.question && item.answer && item.facts.length > 0)
    .slice(0, 6);

  const basedOn = [
    `${pages.length} page${pages.length === 1 ? "" : "s"} from your website`,
    `${inputs.facts.length} approved fact${inputs.facts.length === 1 ? "" : "s"}`,
    inputs.gaps.length ? `${inputs.gaps.length} question${inputs.gaps.length === 1 ? "" : "s"} where AI didn't name you` : "no AI search check yet",
  ];
  return {
    body: { company: inputs.company, domain: inputs.domain, pages: fixes, faq, schema: schemaMarkup({ company: inputs.company, domain: inputs.domain, description: inputs.summary, faq }), basedOn },
    usage,
  };
}
