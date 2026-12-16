import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import { checkDrafts } from "./draft-check.ts";
import type { AdDraft } from "./types.ts";
import { voiceBlock } from "../brand/rules.ts";

/**
 * Writes ad drafts from what's already been checked: approved facts about
 * the business, customers' own words and the angles competitors leave open.
 * Every draft lists the facts it relies on; any that aren't approved are
 * flagged so nothing unproven goes out.
 */

const DraftSchema = z.object({
  ads: z
    .array(
      z.object({
        angle: z.string().describe("Two to four words naming the idea"),
        primaryText: z.string().describe("The main ad text, in the format given"),
        headline: z.string().describe("The headline, in the format given"),
        description: z.string().describe("The description, in the format given"),
        claimsUsed: z.array(z.string()).describe("The exact approved fact statements this ad relies on, copied word for word"),
      }),
    )
    .describe("Six ads, each a different angle"),
});

/** What each platform's ads look like, so drafts fit where they'll run. */
export const DRAFT_FORMATS = {
  meta: { name: "Facebook and Instagram", spec: "Primary text: two to four short sentences, under 60 words. Headline under 40 characters. Description under 30 characters." },
  google: { name: "Google search", spec: "Google responsive search ad: primary text is a description under 90 characters; headline under 30 characters; description field is a second description under 90 characters. Match what someone typed into Google." },
  tiktok: { name: "TikTok", spec: "Primary text is the on-screen script for a 15-second video, three short lines, spoken style; headline is the ad text under 100 characters; description is the call to action, two to four words." },
  x: { name: "X", spec: "Primary text is the post, under 250 characters, conversational; headline is the website card headline under 70 characters; description under 30 characters." },
  linkedin: { name: "LinkedIn", spec: "LinkedIn single image ad for business buyers: primary text is the introductory text, under 150 characters so it isn't cut off, professional and specific; headline under 70 characters; description under 100 characters." },
  microsoft: { name: "Microsoft (Bing) search", spec: "Microsoft responsive search ad: primary text is a description under 90 characters; headline under 30 characters; description field is a second description under 90 characters. Match what someone typed into Bing." },
} as const;

export type DraftPlatform = keyof typeof DRAFT_FORMATS;

export type DraftContext = {
  /** How the business sounds, from its brand kit. */
  voice?: string;
  platform?: DraftPlatform;
  /** Rewriting one campaign's ads: its name and what's wrong with them now. */
  revise?: { campaignName: string; problem: string };
  company: string;
  summary: string;
  buyer: string;
  approvedClaims: string[];
  neverClaim: string[];
  hooks: string[];
  angles: string[];
  avoid: string[];
};

const SYSTEM = (platform: string) => `You write ${platform} ads for a small business. You may only state facts from the approved list; anything else must be phrased as a question, a feeling or the customer's own words, never as a promise. No made-up numbers, customers, awards or guarantees. Plain, specific, human. No hype words like "revolutionary", "game-changing" or "unlock". Never copy competitors.`;

export async function writeDrafts(context: DraftContext): Promise<{ drafts: AdDraft[]; usage: Usage }> {
  const format = DRAFT_FORMATS[context.platform ?? "meta"];
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Company: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}

${voiceBlock(context.voice)}Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: write ads from the customer's problem and words only, with no factual claims)")}

Never say:
${list([...context.neverClaim, ...context.avoid], "- (nothing listed)")}

Customers' own words (use their language):
${list(context.hooks.slice(0, 12), "- (no customer research yet)")}

Angles competitors leave open:
${list(context.angles, "- (no competitor research yet)")}

Format: ${format.spec}

${context.revise ? `These replace the ads in the campaign "${context.revise.campaignName}", where ${context.revise.problem}. Write six new versions that fix that: a new opening line and a fresh angle in each.` : "Write six ads, each with a different angle."}`;

  const { data, usage } = await generate({ schema: DraftSchema, name: "ad_drafts", system: SYSTEM(format.name), prompt, effort: "medium", maxTokens: 6000 });
  const ads = data.ads.slice(0, 8).map((ad) => ({
    angle: ad.angle.trim(),
    primaryText: ad.primaryText.trim(),
    headline: ad.headline.trim(),
    description: ad.description.trim(),
    claimsUsed: ad.claimsUsed.map((claim) => claim.trim()).filter(Boolean),
  }));
  return { drafts: checkDrafts(ads, context.approvedClaims), usage };
}
