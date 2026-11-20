import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import { checkDrafts } from "./draft-check.ts";
import type { AdDraft } from "./types.ts";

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
        primaryText: z.string().describe("The main ad text: two to four short sentences, under 60 words, plain and specific"),
        headline: z.string().describe("Under 40 characters"),
        description: z.string().describe("Under 30 characters, e.g. the offer or next step"),
        claimsUsed: z.array(z.string()).describe("The exact approved fact statements this ad relies on, copied word for word"),
      }),
    )
    .describe("Six ads, each a different angle"),
});

export type DraftContext = {
  company: string;
  summary: string;
  buyer: string;
  approvedClaims: string[];
  neverClaim: string[];
  hooks: string[];
  angles: string[];
  avoid: string[];
};

const SYSTEM = `You write Facebook and Instagram ads for a B2B company. You may only state facts from the approved list; anything else must be phrased as a question, a feeling or the customer's own words, never as a promise. No made-up numbers, customers, awards or guarantees. Plain, specific, human. No hype words like "revolutionary", "game-changing" or "unlock". Never copy competitors.`;

export async function writeDrafts(context: DraftContext): Promise<{ drafts: AdDraft[]; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Company: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}

Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: write ads from the customer's problem and words only, with no factual claims)")}

Never say:
${list([...context.neverClaim, ...context.avoid], "- (nothing listed)")}

Customers' own words (use their language):
${list(context.hooks.slice(0, 12), "- (no customer research yet)")}

Angles competitors leave open:
${list(context.angles, "- (no competitor research yet)")}

Write six ads, each with a different angle.`;

  const { data, usage } = await generate({ schema: DraftSchema, name: "ad_drafts", system: SYSTEM, prompt, effort: "medium", maxTokens: 6000 });
  const ads = data.ads.slice(0, 8).map((ad) => ({
    angle: ad.angle.trim(),
    primaryText: ad.primaryText.trim(),
    headline: ad.headline.trim(),
    description: ad.description.trim(),
    claimsUsed: ad.claimsUsed.map((claim) => claim.trim()).filter(Boolean),
  }));
  return { drafts: checkDrafts(ads, context.approvedClaims), usage };
}
