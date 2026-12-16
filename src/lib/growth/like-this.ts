import * as z from "zod/v4";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { generate, type Usage } from "@/lib/ai";
import { tooClose } from "./like-rules.ts";
import type { LikeThisVersion } from "./types.ts";

/**
 * "Make one like this": three of the business's own posts modelled on one
 * trending or competitor post. It borrows the format, structure and hook
 * pattern, never the words, names or claims, and states approved facts only.
 */

export type LikeThisContext = {
  company: string;
  summary: string;
  buyer: string;
  approvedClaims: string[];
  neverClaim: string[];
  hooks: string[];
  /** How the business sounds, from its brand kit. Empty when there's none. */
  voice: string;
  /** Where the owner posts, from the Content filters. */
  channels: string[];
};

export type LikeThisPost = { platform: string; about: string; why: string; borrow: string; by: string };

const Schema = z.object({
  versions: z
    .array(
      z.object({
        channel: z.string().describe("Where it goes, e.g. LinkedIn, X, Instagram, TikTok"),
        format: z.string().describe("e.g. post, carousel, thread, short video script"),
        hook: z.string().describe("The first line or first three seconds, under 20 words"),
        body: z.string().describe("The full piece, ready to post: the text, the slides one per line, or the script with what's on screen"),
        callToAction: z.string(),
        borrowed: z.string().describe("What it takes from the original (format, structure or hook pattern), one short sentence"),
        claimsUsed: z.array(z.string()).describe("The approved facts it states, copied word for word"),
      }),
    )
    .describe("Exactly three: the first on the same platform and in the same format as the original; the other two with a different hook, or adapted for another of the owner's channels"),
});

const SYSTEM = `You help a small business make its own version of a post that is working for someone else. Borrow what made it work (the format, the structure, the kind of hook, the pacing), and write everything else fresh for this business. Never reuse the original's wording, names, characters, slogans or claims, and never suggest a link with the original's author. You may only state facts from the approved list; anything else is phrased as a question, a feeling or the buyer's own situation. No made-up numbers, customers, results, reviews or quotes. Plain, specific, human; no hype words.`;

const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);

export async function writeLikeThis(context: LikeThisContext, post: LikeThisPost): Promise<{ versions: LikeThisVersion[]; usage: Usage }> {
  const prompt = `Business: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}
${context.voice ? `How it sounds:\n${context.voice}\n` : ""}
Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: no factual claims at all)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Customers' own words:
${list(context.hooks.slice(0, 8), "- (no customer research yet)")}

The owner's channels: ${context.channels.join(", ") || "any"}

The post to model (${post.by ? `by ${post.by}, a competitor, ` : ""}on ${post.platform}):
${post.about}
Why it works: ${post.why}
${post.borrow ? `What to borrow: ${post.borrow}` : ""}`;

  const { data, usage } = await generate({ schema: Schema, name: "like_this", system: SYSTEM, prompt, effort: "low", maxTokens: 4000, tooLong: "Try again." });
  const versions = data.versions.slice(0, 3).map((version) => {
    const claimsUsed = version.claimsUsed.map((claim) => claim.trim()).filter(Boolean);
    return {
      ...version,
      claimsUsed,
      unapproved: unapprovedClaims(claimsUsed, context.approvedClaims),
      tooClose: tooClose(post.about, `${version.hook} ${version.body}`),
    };
  });
  return { versions, usage };
}

export function sampleLikeThis(): LikeThisVersion[] {
  return [
    { channel: "LinkedIn", format: "post", hook: "Three things we stopped doing this year.", body: "Three things we stopped doing this year.\n\n1. Guessing which ads work.\n2. Writing every email from scratch.\n3. Waiting a month for a report.\n\nWhat would you stop first?", callToAction: "Tell us in the comments.", borrowed: "The numbered 'things we stopped doing' list.", claimsUsed: [], unapproved: [], tooClose: false },
    { channel: "X", format: "thread", hook: "Most small teams check their ads once a month. Here's why that's too late:", body: "Most small teams check their ads once a month. Here's why that's too late:\n\n1/ A tired ad keeps spending every day.\n2/ The cheapest campaign never gets more money.\n3/ Nobody notices until the report.", callToAction: "Follow for the rest.", borrowed: "A bold opening line followed by a short numbered thread.", claimsUsed: [], unapproved: [], tooClose: false },
    { channel: "Instagram", format: "carousel", hook: "Before / after: one week of ads", body: "Slide 1: Before / after: one week of ads\nSlide 2: Before: four tabs, no answer\nSlide 3: After: one decision per campaign\nSlide 4: Try it on your own account", callToAction: "Link in bio.", borrowed: "The before-and-after carousel.", claimsUsed: [], unapproved: [], tooClose: false },
  ];
}
