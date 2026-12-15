import * as z from "zod/v4";
import { generate, type Usage } from "@/lib/ai";
import { cleanSteps, type FlowStep } from "./rules.ts";

/** Writes three follow-up emails for new leads, from approved facts only. The owner edits them before turning them on. */

const FlowSchema = z.object({
  emails: z
    .array(
      z.object({
        day: z.number().int().describe("Days after the lead arrived: 1, then about 4, then about 10"),
        subject: z.string().describe("Under 60 characters, plain, like a person writes"),
        body: z.string().describe("Under 120 words. Starts 'Hi {name},'. Paragraphs separated by a blank line. Signed with the owner's first name or the business name. One clear ask."),
      }),
    )
    .describe("Exactly three emails"),
});

export type FlowContext = { company: string; summary: string; buyer: string; approvedClaims: string[]; neverClaim: string[]; hooks: string[] };

const SYSTEM = `You write short follow-up emails from a small business owner to people who just left their details on the business's website. They asked to hear back, so be warm and direct, not salesy. Each email has one clear ask: reply with a question, or book a call. Use only the approved facts; never invent numbers, customers, offers, discounts or deadlines. No hype words, no "just following up", no "I hope this finds you well". Write {name} where the person's first name goes.`;

export async function writeFlow(context: FlowContext): Promise<{ steps: FlowStep[]; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Business: ${context.company}
What it sells: ${context.summary || "not given"}
Who buys: ${context.buyer || "not given"}

Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: write without factual claims)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Customers' own words:
${list(context.hooks.slice(0, 10), "- (no customer research yet)")}

Write three emails: day 1 (thanks, and what happens next), about day 4 (the most useful fact for them), about day 10 (a short, friendly last note that makes it easy to say yes or no).`;
  const { data, usage } = await generate({ schema: FlowSchema, name: "follow_up_emails", system: SYSTEM, prompt, effort: "medium", maxTokens: 2500 });
  const steps = cleanSteps(data.emails.slice(0, 3));
  if (typeof steps === "string") throw new Error(`BAD_STEPS: ${steps}`);
  return { steps, usage };
}

/** The sequence to start from before an AI key is added: plain, and with no facts in it. */
export function starterSteps(company: string): FlowStep[] {
  return [
    { day: 1, subject: `Thanks for getting in touch with ${company}`.slice(0, 120), body: `Hi {name},\n\nThanks for leaving your details. I'll look at what you need and come back to you shortly.\n\nIf it's easier, just reply to this email with a good time to talk.\n\n${company}` },
    { day: 4, subject: "A quick question", body: `Hi {name},\n\nWhat made you look for help with this now? Knowing that helps me point you to the right thing.\n\nJust hit reply.\n\n${company}` },
    { day: 10, subject: "Should I close your request?", body: `Hi {name},\n\nI haven't heard back, which is completely fine. If now isn't the right time, reply "later" and I'll leave it there.\n\n${company}` },
  ];
}
