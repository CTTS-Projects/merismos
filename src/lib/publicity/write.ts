import * as z from "zod/v4";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { addUsage, generate, searchAnswer, type Usage } from "@/lib/ai";
import { voiceBlock } from "../brand/rules.ts";
import { keepFoundLink } from "../growth/links.ts";
import { datelineFor, NEWS_KINDS, type Journalist, type NewsKind, type PressRelease } from "./rules.ts";

/**
 * Press releases and journalist pitches, from the owner's own news and
 * approved facts. Journalists come from a live search; every link must come
 * from that search, and no email address is ever guessed.
 */

export type PublicityContext = {
  company: string;
  domain: string;
  summary: string;
  buyer: string;
  segments: string[];
  competitors: string[];
  approvedClaims: string[];
  neverClaim: string[];
  voice: string;
};

const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);

function businessBlock(context: PublicityContext): string {
  return `Business: ${context.company}${context.domain ? ` (${context.domain})` : ""}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}

${voiceBlock(context.voice)}Approved facts (the only facts about the business you may state):
${list(context.approvedClaims, "- (none approved yet: state no facts beyond the owner's news)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}`;
}

/* Press release ------------------------------------------------------------ */

export type ReleaseInput = { news: string; kind: NewsKind; city: string; date: string; quoteBy: string; contact: string };

const ReleaseSchema = z.object({
  headline: z.string().describe("Under 100 characters, says the news plainly, no hype"),
  subhead: z.string().describe("One sentence that adds the most useful detail"),
  paragraphs: z.array(z.string()).describe("Three or four short paragraphs. The first says who, what, when and why it matters in two sentences. Later ones add detail and context"),
  quote: z.string().describe("A short, natural quote for the person named, saying why this matters to customers. No hype, no facts beyond the approved list and the news"),
  about: z.string().describe("Two or three sentences about the business: what it does and for whom, using only approved facts"),
  claimsUsed: z.array(z.string()).describe("The approved facts it states, copied word for word. Don't list the owner's news"),
});

const RELEASE_SYSTEM = `You write press releases for small businesses in the standard newswire format. Journalists skim, so be plain, specific and short: the news first, then why it matters. You may state the owner's news as given, and facts from the approved list; nothing else. No made-up numbers, customers, awards, partners, quotes from anyone but the person named, or claims of being first, best or leading. No hype words.`;

export async function writePressRelease(context: PublicityContext, input: ReleaseInput): Promise<{ release: PressRelease; usage: Usage }> {
  const kind = NEWS_KINDS.find((item) => item.key === input.kind)?.label ?? "News";
  const prompt = `${businessBlock(context)}

The owner's news (${kind.toLowerCase()}), in their words:
${input.news}

The quote is from: ${input.quoteBy || `the founder of ${context.company}`}`;
  const { data, usage } = await generate({ schema: ReleaseSchema, name: "press_release", system: RELEASE_SYSTEM, prompt, effort: "medium", maxTokens: 3000, tooLong: "Shorten the news a little." });
  const claimsUsed = data.claimsUsed.map((claim) => claim.trim()).filter(Boolean);
  return {
    release: {
      headline: data.headline,
      subhead: data.subhead,
      dateline: datelineFor(input.city, input.date),
      paragraphs: data.paragraphs.slice(0, 5),
      quote: { text: data.quote.replace(/^["“]|["”]$/g, ""), by: input.quoteBy || `the founder of ${context.company}` },
      about: data.about,
      contact: input.contact,
      claimsUsed,
      unapproved: unapprovedClaims(claimsUsed, context.approvedClaims),
    },
    usage,
  };
}

/* Journalists -------------------------------------------------------------- */

const SEARCH_SYSTEM = `You find journalists, newsletter writers, podcast hosts and publications who cover a market. Search the web and X for real, recent articles, posts and episodes. Report only what you actually find, each with the full link to the piece. Never invent people, pieces, links or email addresses. If a public contact page or pitch page is shown, give its link; never guess an email.`;

const JournalistSchema = z.object({
  journalists: z
    .array(
      z.object({
        name: z.string().describe("The person, or the publication's name if no person is named"),
        outlet: z.string(),
        kind: z.enum(["journalist", "newsletter", "podcast", "publication"]),
        covers: z.string().describe("What they write about, one short sentence"),
        recentTitle: z.string().describe("The title of their recent piece about this market"),
        recentLink: z.string().describe("The full https link to that piece exactly as in the research notes, or empty"),
        whyThem: z.string().describe("Why this business's news fits them, one sentence"),
        contactLink: z.string().describe("A public contact or pitch page link exactly as in the research notes, or empty. Never an email address"),
        pitchSubject: z.string().describe("Under 70 characters, specific, no clickbait"),
        pitchBody: z.string().describe("Under 130 words. Opens by referring to their recent piece, then the news and why their readers care, then a simple offer (more details, a call, a demo). Signed with the business name. Only approved facts and the owner's news"),
        claimsUsed: z.array(z.string()).describe("The approved facts the pitch states, copied word for word"),
      }),
    )
    .describe("Up to ten, best fit first; only people or outlets found in the research"),
});

const PITCH_SYSTEM = `You turn research about journalists into short, personal pitches for a small business. Each pitch must show it was written for that person: mention their recent piece. Plain and respectful; no flattery, no hype, no follow-up pressure. You may only state the owner's news and approved facts. Links must be copied exactly from the research notes or left empty. Never invent email addresses.`;

export async function findJournalists(context: PublicityContext, news: string, onProgress: (message: string) => void): Promise<{ journalists: Journalist[]; sources: { url: string; title: string }[]; usage: Usage }> {
  onProgress("Searching for journalists, newsletters and podcasts in your market");
  const research = await searchAnswer({
    system: SEARCH_SYSTEM,
    prompt: `${businessBlock(context)}
Customer groups: ${context.segments.join(", ") || "not given"}
Competitors: ${context.competitors.join(", ") || "not given"}
${news ? `The news to pitch: ${news}\n` : ""}
Find up to twelve journalists, newsletter writers, podcast hosts or publications who wrote about this market, these buyers' problems or these competitors in the last six months. For each: their name, the outlet, the link to the recent piece, what they cover, and a public contact or pitch page if one is shown.`,
    x: true,
    maxTokens: 6000,
  });

  onProgress("Writing a pitch for each one");
  const { data, usage } = await generate({
    schema: JournalistSchema,
    name: "media_list",
    system: PITCH_SYSTEM,
    prompt: `${businessBlock(context)}
${news ? `\nThe news to pitch: ${news}\n` : "\nNo specific news: pitch the business as an example or source for stories they already write.\n"}
Research notes (the only source for people, pieces and links):
${research.text}

Links the search returned:
${list(research.citations.map((citation) => citation.url), "- (none listed separately; use links written in the notes)")}`,
    effort: "medium",
    maxTokens: 9000,
    tooLong: "Try again with shorter news.",
  });

  const link = (value: string) => (value ? keepFoundLink(value, research.text, research.citations) : null);
  const journalists = data.journalists.slice(0, 10).map((item): Journalist => {
    const claimsUsed = item.claimsUsed.map((claim) => claim.trim()).filter(Boolean);
    return {
      name: item.name,
      outlet: item.outlet,
      kind: item.kind,
      covers: item.covers,
      recentTitle: item.recentTitle,
      recentLink: link(item.recentLink),
      whyThem: item.whyThem,
      contactLink: /@/.test(item.contactLink) ? null : link(item.contactLink),
      pitch: { subject: item.pitchSubject, body: item.pitchBody },
      claimsUsed,
      unapproved: unapprovedClaims(claimsUsed, context.approvedClaims),
    };
  });
  // Someone whose piece can't be traced back to the search isn't shown.
  return { journalists: journalists.filter((item) => item.recentLink), sources: research.citations.slice(0, 20), usage: research.usage ? addUsage(research.usage, usage) : usage };
}
