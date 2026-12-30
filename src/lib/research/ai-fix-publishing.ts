import { htmlToText, normalizeForMatch } from "../analysis/text.ts";
import type { AiFixesBody, PageFix } from "./ai-fixes-rules.ts";

export type PublishedCheck = { label: string; found: boolean };
export type PublishedFix = { checks: PublishedCheck[]; checkedAt: string; example: boolean };

/** The FAQ and its matching markup go on the first recommended page (usually the homepage). */
export function fixExtras(result: AiFixesBody, page: PageFix) {
  return result.pages[0]?.url === page.url ? { faq: result.faq, schema: result.schema } : { faq: [], schema: "" };
}

export function pageUpdatePrompt(result: AiFixesBody, page: PageFix): string {
  const { faq, schema } = fixExtras(result, page);
  const lines = [
    'Update the "' + page.title + '" page for ' + result.company + '.',
    'Page: ' + page.url,
    'Buyer question to answer: ' + page.question,
    '',
    'Keep the current design, brand voice, links, and primary call to action. Make these changes on this page only.',
    'Use only the approved facts below for new claims. Leave unknown details out and list them for review. Never invent a price, metric, name, or customer quote.',
    '',
    ...(page.facts.length ? ['Approved facts:', ...page.facts.map((fact) => '- ' + fact)] : ['Ask the owner to confirm the facts needed for a new opening before drafting one.']),
  ];
  if (page.backed) lines.push('', 'Place this opening just below the main heading so it answers the buyer question early:', page.opening);
  if (page.numbers.length) lines.push('', 'Evidence to put near the claim it supports. Items marked "Publish:" need real figures from the owner before they go live:', ...page.numbers.map((number) => '- ' + number));
  if (page.author) lines.push('', 'Byline or point of contact, using a confirmed name and role: ' + page.author);
  if (page.other) lines.push('', 'Additional update to review: ' + page.other);
  if (faq.length) lines.push('', 'Add these questions and answers near the bottom as a visible FAQ:', ...faq.flatMap((item) => [item.question, item.answer]));
  if (schema) lines.push('', 'Add the following structured data using the site’s SEO settings or page head. Update existing equivalent entries to avoid duplicates. Keep the FAQ markup in sync with the visible answers.', schema);
  lines.push('', 'Return the edited page or a list of exact edits for review. After approval, publish, then check the public URL. Keep the agreed opening and FAQ text word for word so Merismos can check them.');
  return lines.join('\n');
}

type SchemaObject = Record<string, unknown>;

function schemaEntries(value: unknown): SchemaObject[] {
  if (Array.isArray(value)) return value.flatMap(schemaEntries);
  if (!value || typeof value !== "object") return [];
  const node = value as SchemaObject;
  return [node, ...schemaEntries(node["@graph"])];
}

function structuredData(html: string): SchemaObject[] {
  return [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)].flatMap((match) => {
    try {
      return schemaEntries(JSON.parse(match[1]));
    } catch {
      return [];
    }
  });
}

function schemaType(node: SchemaObject, type: string) {
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  return types.some((value) => value === type || value === "https://schema.org/" + type || value === "http://schema.org/" + type);
}

function pageHost(value: unknown) {
  if (typeof value !== "string") return null;
  return URL.parse(value)?.hostname.replace(/^www\./, "") ?? null;
}

function sameText(actual: unknown, expected: string) {
  return typeof actual === "string" && normalizeForMatch(actual) === normalizeForMatch(expected);
}

/** Compares the saved copy with publicly served HTML. Punctuation and spacing may differ. */
export function verifyPageFix(result: AiFixesBody, page: PageFix, html: string): PublishedCheck[] {
  const { faq, schema } = fixExtras(result, page);
  const body = html.replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, "").replace(/<\/?header\b[^>]*>/gi, "");
  const text = " " + normalizeForMatch(htmlToText(body)) + " ";
  const includes = (copy: string) => {
    const normalized = normalizeForMatch(copy);
    return Boolean(normalized && text.includes(" " + normalized + " "));
  };
  const checks: PublishedCheck[] = page.backed ? [{ label: "New opening text", found: includes(page.opening) }] : [];
  if (faq.length) checks.push({ label: "FAQ questions and answers", found: faq.every((item) => includes(item.question) && includes(item.answer)) });
  if (schema) {
    const actual = structuredData(html);
    const expected = structuredData(schema).find((node) => schemaType(node, "Organization"));
    checks.push({
      label: "Organization markup",
      found: Boolean(expected && actual.some((node) => schemaType(node, "Organization") && sameText(node.name, String(expected.name)) && (!expected.url || pageHost(node.url) === pageHost(expected.url)))),
    });
    if (faq.length) {
      const questions = actual.filter((node) => schemaType(node, "FAQPage")).flatMap((node) => schemaEntries(node.mainEntity));
      checks.push({
        label: "FAQ markup",
        found: faq.every((item) => questions.some((node) => schemaType(node, "Question") && sameText(node.name, item.question)
          && schemaEntries(node.acceptedAnswer).some((answer) => schemaType(answer, "Answer") && typeof answer.text === "string" && sameText(htmlToText(answer.text), item.answer)))),
      });
    }
  }
  return checks;
}
