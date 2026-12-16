import * as z from "zod/v4";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { generate, type Usage } from "@/lib/ai";
import type { RunMeta } from "@/lib/research/types";
import { cleanScript, type VideoScript } from "./rules.ts";
import { voiceBlock } from "../brand/rules.ts";

/**
 * Writes short motion-text video ads: words on screen plus an optional
 * voiceover, from approved facts only. No people and no customer quotes, so
 * nothing can pass for a real customer.
 */

export type WrittenScript = VideoScript & { unapproved: string[] };

export type VideoScriptsResult = RunMeta & { scripts: WrittenScript[]; company: string; domain: string; goal: string };

const ScriptsSchema = z.object({
  scripts: z
    .array(
      z.object({
        angle: z.string().describe("Two to five words naming the idea"),
        scenes: z
          .array(
            z.object({
              text: z.string().describe("The words on screen, under 60 characters, big and readable on a phone"),
              seconds: z.number().describe("How long it stays on screen: 1.5 to 4 seconds, longer for more words"),
            }),
          )
          .describe("3 to 5 scenes. The first stops the scroll; the last says what to do"),
        voiceover: z.string().describe("What a calm voice says over the whole video: 35 to 70 words of natural spoken English"),
        cta: z.string().describe("The closing card's call to action, two to four words"),
        facts: z.array(z.string()).describe("The exact approved fact statements this video relies on, copied word for word"),
      }),
    )
    .describe("Exactly three scripts with clearly different angles"),
});

export type VideoContext = {
  /** How the business sounds, from its brand kit. */
  voice?: string;
  company: string;
  summary: string;
  buyer: string;
  approvedClaims: string[];
  neverClaim: string[];
  hooks: string[];
  angles: string[];
  /** What none of the competitors' ads say, from their Ad Library look-up. */
  gaps: string[];
  goal: string;
};

const SYSTEM = `You write short video ads for Facebook, Instagram and TikTok feeds: big words on screen that change every few seconds, with an optional voiceover. Most people watch with the sound off, so the words on screen must make sense alone; the voiceover adds to them and never contradicts them. You may only state facts from the approved list; anything else is phrased as the viewer's problem, a question or a feeling, never a promise. No made-up numbers, customers, reviews, quotes, testimonials or awards. Never write as if a customer or any person is speaking: there are no people in these videos. Plain, specific words. No hype words such as "revolutionary", "seamless", "unlock" or "game-changing".`;

export async function writeVideoScripts(context: VideoContext): Promise<{ scripts: WrittenScript[]; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Company: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}
What the video should get people to do: ${context.goal || "visit the website"}

${voiceBlock(context.voice)}Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: write from the viewer's problem only, with no factual claims)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Customers' own words (for the problem and the language, not to quote):
${list(context.hooks.slice(0, 12), "- (no customer research yet)")}

Angles competitors leave open:
${list([...context.angles, ...context.gaps].slice(0, 10), "- (no competitor research yet)")}

Write three video scripts with clearly different angles, so they can be tested against each other.`;

  const { data, usage } = await generate({ schema: ScriptsSchema, name: "video_scripts", system: SYSTEM, prompt, effort: "medium", maxTokens: 3000 });
  const scripts: WrittenScript[] = [];
  data.scripts.slice(0, 3).forEach((raw, index) => {
    const script = cleanScript(raw, `v${index + 1}`);
    if (typeof script === "string") return;
    const unapproved = unapprovedClaims(script.facts, context.approvedClaims);
    scripts.push({ ...script, facts: script.facts.filter((fact) => !unapproved.includes(fact)), unapproved });
  });
  if (scripts.length === 0) throw new Error("NO_SCRIPTS");
  return { scripts, usage };
}

/** What written scripts look like before an AI key is added. */
export function sampleVideoScripts(): VideoScriptsResult {
  return {
    mode: "development",
    createdAt: new Date().toISOString(),
    saved: null,
    company: "Sample Co",
    domain: "sample.example",
    goal: "Book a call",
    scripts: [
      {
        id: "v1",
        angle: "Stop chasing invoices",
        scenes: [
          { text: "Still chasing unpaid invoices on Fridays?", seconds: 2.5 },
          { text: "Sample Co sends the reminders for you", seconds: 2.5 },
          { text: "Polite. On time. In your words.", seconds: 2.2 },
          { text: "Set up in under 15 minutes", seconds: 2.2 },
        ],
        voiceover: "If Friday afternoons go on chasing invoices, Sample Co can take that off your plate. It sends polite reminders before and after the due date, in words you approve, and stops the moment you're paid. Most agencies are set up in under fifteen minutes.",
        cta: "Book a call",
        facts: ["Setup takes under 15 minutes for most agencies."],
        unapproved: [],
      },
      {
        id: "v2",
        angle: "Works with your tools",
        scenes: [
          { text: "Your invoices are already in Xero", seconds: 2.4 },
          { text: "So the reminders should be too", seconds: 2.2 },
          { text: "Sample Co works with Xero and QuickBooks", seconds: 2.8 },
        ],
        voiceover: "Your invoices already live in Xero or QuickBooks. Sample Co connects to both and reminds clients for you, so nothing gets copied by hand.",
        cta: "See how it works",
        facts: ["Works with Xero and QuickBooks."],
        unapproved: [],
      },
      {
        id: "v3",
        angle: "Keep it friendly",
        scenes: [
          { text: "Asking for money shouldn't feel awkward", seconds: 2.6 },
          { text: "Friendly reminders, sent at the right time", seconds: 2.6 },
          { text: "You approve every word first", seconds: 2.2 },
        ],
        voiceover: "Asking a client to pay shouldn't put the relationship at risk. Sample Co sends friendly reminders at the right time, and you approve every word first.",
        cta: "Book a call",
        facts: [],
        unapproved: [],
      },
    ],
  };
}
