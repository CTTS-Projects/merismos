import * as z from "zod/v4";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { generate, type Usage } from "@/lib/ai";
import { cleanVersion, type LandingVersion, type VersionKey } from "./rules.ts";
import { voiceBlock } from "../brand/rules.ts";

/**
 * Writes two versions of a landing page, each from a different angle, using
 * only approved facts. The owner edits them before anything goes live.
 */

const PageSchema = z.object({
  name: z.string().describe("A short internal name for the page, e.g. 'Invoice reminders for agencies'"),
  versions: z
    .array(
      z.object({
        angle: z.string().describe("Two to four words naming the idea"),
        headline: z.string().describe("Under 70 characters: what the buyer gets, in their words"),
        subhead: z.string().describe("One or two sentences, under 200 characters, saying who it's for and why it's different"),
        points: z.array(z.string()).describe("Three short points, each under 120 characters, each a concrete benefit"),
        cta: z.string().describe("Button text, two to four words, e.g. 'Book a call', 'Get a quote'"),
        facts: z.array(z.string()).describe("The exact approved fact statements this version relies on, copied word for word"),
      }),
    )
    .describe("Exactly two versions with clearly different angles"),
});

export type PageContext = {
  /** How the business sounds, from its brand kit. */
  voice?: string;
  company: string;
  summary: string;
  buyer: string;
  approvedClaims: string[];
  neverClaim: string[];
  hooks: string[];
  angles: string[];
  /** What the page is for, from the owner, e.g. "book a call" or "get a quote for a kitchen". */
  goal: string;
};

export type WrittenPage = { name: string; versions: LandingVersion[]; unapproved: Record<VersionKey, string[]> };

const SYSTEM = `You write landing pages for small businesses. One page, one goal: the visitor leaves their details. You may only state facts from the approved list; anything else is phrased as the customer's problem, a question or a feeling, never a promise. No made-up numbers, customers, reviews, awards or guarantees. Plain, specific, human words. No hype words such as "revolutionary", "seamless", "unlock" or "game-changing".`;

export async function writePage(context: PageContext): Promise<{ page: WrittenPage; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Company: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}
What the page is for: ${context.goal}

${voiceBlock(context.voice)}Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: write from the customer's problem only, with no factual claims)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Customers' own words:
${list(context.hooks.slice(0, 12), "- (no customer research yet)")}

Angles competitors leave open:
${list(context.angles, "- (no competitor research yet)")}

Write two versions of the page with clearly different angles, so they can be tested against each other.`;

  const { data, usage } = await generate({ schema: PageSchema, name: "landing_page", system: SYSTEM, prompt, effort: "medium", maxTokens: 3000 });
  const keys: VersionKey[] = ["a", "b"];
  const versions: LandingVersion[] = [];
  const unapproved: Record<VersionKey, string[]> = { a: [], b: [] };
  data.versions.slice(0, 2).forEach((raw, index) => {
    const key = keys[index];
    const version = cleanVersion({ key, ...raw });
    if (typeof version === "string") return;
    unapproved[key] = unapprovedClaims(version.facts, context.approvedClaims);
    versions.push({ ...version, facts: version.facts.filter((fact) => !unapproved[key].includes(fact)) });
  });
  if (versions.length === 0) throw new Error("NO_VERSIONS");
  // If only the second one was usable, it becomes version A.
  if (versions[0].key !== "a") {
    versions[0] = { ...versions[0], key: "a" };
    unapproved.a = unapproved.b;
    unapproved.b = [];
  }
  const name = data.name.replace(/\s+/g, " ").trim().slice(0, 120) || `${context.company}: ${context.goal}`.slice(0, 120);
  return { page: { name, versions, unapproved }, usage };
}

/** What a written page looks like before an AI key is added. */
export function samplePage(): WrittenPage {
  return {
    name: "Invoice reminders for agencies",
    versions: [
      {
        key: "a",
        angle: "Get paid on time",
        headline: "Get paid on time without chasing clients",
        subhead: "Sample Co sends polite, automatic reminders for unpaid invoices, so small agencies stop spending Fridays on follow-ups.",
        points: ["Set up in under 15 minutes", "Works with Xero and QuickBooks", "Stops reminding the moment an invoice is paid"],
        cta: "Book a 15-minute call",
        facts: ["Setup takes under 15 minutes for most agencies.", "Works with Xero and QuickBooks."],
      },
      {
        key: "b",
        angle: "Keep client relationships",
        headline: "Late invoices, handled kindly",
        subhead: "Reminders that sound like you, sent at the right time, so asking for money never gets awkward.",
        points: ["Friendly wording you approve first", "Sent before and after the due date", "Works with Xero and QuickBooks"],
        cta: "See how it works",
        facts: ["Works with Xero and QuickBooks."],
      },
    ],
    unapproved: { a: [], b: [] },
  };
}
