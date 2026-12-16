import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import type { BrandVoice } from "./rules.ts";

/** Writes the tone of voice from how the business already writes and how its customers talk. */

export type VoiceContext = { company: string; summary: string; buyer: string; websiteText: string; hooks: string[]; approvedClaims: string[] };

const Schema = z.object({
  summary: z.string().describe("One sentence: how this business sounds, e.g. 'Plain and warm, like a helpful expert talking to a busy owner.'"),
  traits: z.array(z.string()).describe("Three to five tone words, e.g. plain, warm, direct"),
  use: z.array(z.string()).describe("Four to six words or short phrases it uses, taken from its own website or customers' words"),
  avoid: z.array(z.string()).describe("Four to six things it never does or says, e.g. 'hype words like revolutionary', 'exclamation marks'"),
  examples: z.array(z.string()).describe("Three short lines in this voice. State only approved facts, or none at all"),
});

const SYSTEM = `You describe how a small business sounds so others can write like it. Base it on its own website text and its customers' words, not on what sounds impressive. Be specific and practical. Example lines may only state facts from the approved list; otherwise they state no facts. Plain words.`;

export async function writeBrandVoice(context: VoiceContext): Promise<{ voice: BrandVoice; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Business: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}

Approved facts:
${list(context.approvedClaims, "- (none approved yet)")}

Customers' own words:
${list(context.hooks.slice(0, 10), "- (no customer research yet)")}

Its website's home page, as text:
${context.websiteText || "(no website, or it couldn't be read: base it on the business and customers above)"}`;
  const { data, usage } = await generate({ schema: Schema, name: "brand_voice", system: SYSTEM, prompt, effort: "low", maxTokens: 2000, tooLong: "Try again." });
  return { voice: { summary: data.summary, traits: data.traits.slice(0, 5), use: data.use.slice(0, 8), avoid: data.avoid.slice(0, 8), examples: data.examples.slice(0, 3) }, usage };
}
