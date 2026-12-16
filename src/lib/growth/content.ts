import * as z from "zod/v4";
import { addUsage, generate, searchAnswer, type Usage } from "@/lib/ai";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { keepFoundLink } from "./links.ts";
import { CONTENT_PLATFORMS, type ContentFilters, type ContentResearch } from "./types";
import { voiceBlock } from "../brand/rules.ts";

/**
 * Content in two steps. First, a live search of the web and X for what's
 * working in this market right now: trending posts, viral formats and what
 * competitors are posting. Then one piece made for this business that rides
 * the strongest of those, and a set of pieces around it. Facts stay limited
 * to what the owner approved; competitors are studied, never copied.
 */

export type ContentContext = {
  /** How the business sounds, from its brand kit. */
  voice?: string;
  company: string;
  domain: string;
  summary: string;
  buyer: string;
  segments: string[];
  approvedClaims: string[];
  neverClaim: string[];
  competitors: string[];
  hooks: string[];
  anglesToOwn: string[];
  /** Optional: a topic or product the owner wants to focus on. */
  focus: string;
  /** Where to look and how far back. Missing means every platform, last 30 days. */
  platforms?: ContentFilters["platforms"];
  days?: ContentFilters["days"];
};

const RESEARCH_SYSTEM = `You research social media and marketing content for a small business. Search the web and X for real, recent posts and campaigns. Report only what you actually find. Give the full link for every post or page you mention. Never invent posts, people, numbers or links. If likes, views or shares are visible, report them; if not, say "engagement not shown". Write plainly.`;

function list(items: string[], empty: string): string {
  return items.length ? items.map((item) => `- ${item}`).join("\n") : empty;
}

export function researchPrompt(context: ContentContext): string {
  const platforms = context.platforms?.length ? context.platforms : [...CONTENT_PLATFORMS];
  const where = platforms.join(", ");
  const days = context.days ?? 30;
  return `Business: ${context.company}${context.domain ? ` (${context.domain})` : ""}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}
Customer groups: ${context.segments.join(", ") || "not given"}
Competitors to watch: ${context.competitors.join(", ") || "find the two or three closest ones yourself"}
${context.focus ? `Focus on: ${context.focus}\n` : ""}
Only look on: ${where}. Only posts from the last ${days} days.
1. Five trending topics or posts that this business's buyers are engaging with right now. For each: the link, the platform, what the post or trend is, and why it took off.
2. Up to six recent posts, ads or campaigns by the competitors listed${context.competitors.length ? " (only these competitors)" : ""}. For each: the competitor, the link, the platform, what they said and the angle they took.
3. Three content formats that are working right now for businesses like this one, and why.`;
}

const ItemLink = z.string().describe("The full https link exactly as it appears in the research notes, or an empty string if there is none");
const Fit = z.enum(["make", "maybe", "skip"]).describe("make: this business should make its own version now; maybe: could work with care; skip: doesn't suit this business or its buyers");
const Borrow = z.string().describe("For make or maybe: what to borrow for this business's own version (the format, structure or hook pattern, never the words), one sentence. Empty for skip");

const ContentSchema = z.object({
  trends: z.array(z.object({ title: z.string(), platform: z.string(), what: z.string().describe("One or two sentences"), whyItWorks: z.string().describe("One sentence"), link: ItemLink, fit: Fit, borrow: Borrow })).describe("Up to six, strongest first"),
  competitorPosts: z.array(z.object({ competitor: z.string(), platform: z.string(), what: z.string(), angle: z.string().describe("Two to five words"), whyItWorks: z.string(), link: ItemLink, fit: Fit, borrow: Borrow })).describe("Up to six"),
  formats: z.array(z.object({ name: z.string(), why: z.string() })).describe("Up to four"),
  hero: z.object({
    title: z.string().describe("Short working title"),
    channel: z.string().describe("Where it goes first, e.g. LinkedIn, X, Instagram, TikTok"),
    format: z.string().describe("e.g. short video, carousel, thread, post"),
    hook: z.string().describe("The first line or first three seconds, under 20 words"),
    body: z.string().describe("The full piece: the post text, the slides one per line, or the video script with what's on screen"),
    callToAction: z.string(),
    ridesOn: z.string().describe("Which trend or competitor gap from the research it uses"),
    whyItShouldWork: z.string().describe("One or two sentences tied to the research"),
    claimsUsed: z.array(z.string()).describe("The approved facts it states, copied word for word"),
  }),
  pieces: z
    .array(z.object({ channel: z.string(), format: z.string(), title: z.string(), body: z.string().describe("Ready to post"), claimsUsed: z.array(z.string()) }))
    .describe("Five to seven pieces built around the hero, one per channel or format: an X post, a LinkedIn post, an Instagram carousel, a TikTok or Reels script, an email, a blog outline and an ad"),
  plan: z.array(z.object({ day: z.string().describe("Monday to Sunday"), channel: z.string(), piece: z.string().describe("The piece's title") })).describe("A posting order for the week, five to seven entries"),
});

const WRITE_SYSTEM = `You turn content research into content for one business. Make one standout piece (the hero) tailored to this business that rides the strongest trend or competitor gap, then build pieces around it for other channels. Rules: you may only state facts from the approved list; anything else must be phrased as a question, a feeling or the customer's own words. No made-up numbers, customers, results, awards or guarantees. Learn from competitors but never copy their wording. For every trend and competitor post, say whether this business should make its own version (make, maybe or skip) and what to borrow: mark make only for the two or three best fits for this business's buyers. Plain, specific, human; no hype words. Links must be copied exactly from the research notes or left empty.`;

export async function researchContent(context: ContentContext, onProgress: (message: string) => void): Promise<{ result: Omit<ContentResearch, "mode" | "createdAt" | "saved">; usage: Usage }> {
  onProgress("Searching the web and X for what's working in your market");
  const research = await searchAnswer({ system: RESEARCH_SYSTEM, prompt: researchPrompt(context), x: true, maxTokens: 6000 });

  onProgress("Writing your content from what's working");
  const prompt = `Business: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}
${context.focus ? `Focus: ${context.focus}\n` : ""}
${voiceBlock(context.voice)}Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: no factual claims at all)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Customers' own words:
${list(context.hooks.slice(0, 10), "- (no customer research yet)")}

Angles competitors leave open:
${list(context.anglesToOwn, "- (no competitor comparison yet)")}

Channels the owner cares about: ${(context.platforms?.length ? context.platforms : CONTENT_PLATFORMS).join(", ")}

Research notes from today's search (the only source for trends, competitor posts and links):
${research.text}

Links the search returned:
${list(research.citations.map((citation) => citation.url), "- (none listed separately; use links written in the notes)")}`;

  const { data, usage } = await generate({ schema: ContentSchema, name: "content_plan", system: WRITE_SYSTEM, prompt, effort: "medium", maxTokens: 9000, tooLong: "Try a narrower focus." });
  const link = (value: string) => keepFoundLink(value, research.text, research.citations);
  const check = (claims: string[]) => ({ claimsUsed: claims.map((claim) => claim.trim()).filter(Boolean), unapproved: unapprovedClaims(claims, context.approvedClaims) });

  return {
    result: {
      company: context.company,
      focus: context.focus,
      filters: { competitors: context.competitors, platforms: context.platforms?.length ? context.platforms : [...CONTENT_PLATFORMS], days: context.days ?? 30 },
      trends: data.trends.slice(0, 6).map((item) => ({ ...item, link: link(item.link) })),
      competitorPosts: data.competitorPosts.slice(0, 6).map((item) => ({ ...item, link: link(item.link) })),
      formats: data.formats.slice(0, 4),
      hero: { ...data.hero, ...check(data.hero.claimsUsed) },
      pieces: data.pieces.slice(0, 8).map((piece) => ({ ...piece, ...check(piece.claimsUsed) })),
      plan: data.plan.slice(0, 7),
      sources: research.citations.slice(0, 20),
    },
    usage: research.usage ? addUsage(research.usage, usage) : usage,
  };
}
