import * as z from "zod/v4";
import { unapprovedClaims } from "@/lib/ads/draft-check";
import { generate, type Usage } from "@/lib/ai";
import { MAX_EMAILS } from "./checks.ts";
import type { EmailFacts, OutreachEmail, ReplyKind } from "./types.ts";

/**
 * The AI parts of outreach: writing a short sequence from approved facts and
 * customers' own words, and sorting replies with a suggested answer. Nothing
 * here sends anything.
 */

export type EmailContext = {
  company: string;
  summary: string;
  buyer: string;
  approvedClaims: string[];
  neverClaim: string[];
  hooks: string[];
  angles: string[];
  /** Who the list is, in words: "Heads of marketing at agencies, 11–50 people". */
  audience: string;
  focus: string;
  bookingLink: string;
};

const EmailSchema = z.object({
  emails: z
    .array(
      z.object({
        subject: z.string().describe("First email: 2 to 6 plain words. Follow-ups: empty string, so they go as replies in the same thread"),
        body: z.string().describe("Plain text with line breaks. No signature and no sign-off name: that is added after"),
        waitDays: z.number().describe("Days after the previous email. 0 for the first; 3 for the second; 4 for the third"),
      }),
    )
    .describe("Exactly three emails: a first email and two short follow-ups"),
  claimsUsed: z.array(z.string()).describe("The exact approved fact statements the emails rely on, copied word for word"),
});

const SYSTEM = `You write cold emails for a small business to people at other businesses. They must read like one person writing to another: short, specific, polite, and easy to say no to.

Rules:
- Only state facts from the approved list. Anything else must be a question or the buyer's own problem in their words, never a promise. No made-up numbers, customers, results or guarantees.
- Never pretend to know the person. No "I saw your post", "I noticed you", "loved your work". You only know their first name, company and role.
- Use {{firstName}} in the greeting. You may use {{companyName}} once. No other placeholders.
- One clear, small ask: a reply, or a short call if a booking link is given.
- First email under 110 words. Follow-ups under 70 words, adding something new each time (a different angle or a useful question), never "just bumping this".
- No links except the booking link, written as the plain address. No images, no attachments, no tracking.
- No hype words ("revolutionary", "game-changing", "unlock", "synergy"), no exclamation marks, no fake urgency.
- Don't write a signature, a sign-off name or an unsubscribe line. Merismos adds the sender's name, address and a way to stop the emails.`;

export async function writeEmails(context: EmailContext): Promise<{ emails: OutreachEmail[]; facts: EmailFacts; usage: Usage }> {
  const list = (items: string[], empty: string) => (items.length ? items.map((item) => `- ${item}`).join("\n") : empty);
  const prompt = `Company: ${context.company}
What it sells: ${context.summary || "not given"}
Who usually buys: ${context.buyer || "not given"}
Who these emails go to: ${context.audience || "the people on the list"}
${context.focus ? `Focus on: ${context.focus}\n` : ""}Booking link: ${context.bookingLink || "none (ask for a reply instead)"}

Approved facts (the only facts you may state):
${list(context.approvedClaims, "- (none approved yet: write from the buyer's problem only, with no factual claims about the company)")}

Never say:
${list(context.neverClaim, "- (nothing listed)")}

Customers' own words (use their language for the problem):
${list(context.hooks.slice(0, 10), "- (no customer research yet)")}

Angles competitors leave open:
${list(context.angles.slice(0, 6), "- (no competitor research yet)")}

Write the three emails.`;

  const { data, usage } = await generate({ schema: EmailSchema, name: "outreach_emails", system: SYSTEM, prompt, effort: "medium", maxTokens: 3000 });
  const waits = [0, 3, 4];
  const emails = data.emails.slice(0, MAX_EMAILS).map((email, index) => ({
    subject: index === 0 ? email.subject.trim().slice(0, 120) : "",
    body: email.body.trim().slice(0, 4000),
    waitDays: index === 0 ? 0 : Math.min(14, Math.max(1, Math.round(email.waitDays) || waits[index])),
  }));
  const claimsUsed = data.claimsUsed.map((claim) => claim.trim()).filter(Boolean);
  return { emails, facts: { claimsUsed, unapproved: unapprovedClaims(claimsUsed, context.approvedClaims) }, usage };
}

// --- Replies ------------------------------------------------------------------

export const REPLY_KINDS: Record<ReplyKind, string> = {
  interested: "Interested",
  question: "Has a question",
  later: "Not now",
  not_interested: "Not interested",
  stop: "Asked to stop",
  out_of_office: "Out of office",
  wrong_person: "Wrong person",
  other: "Other",
};

/** Replies worth answering get a suggested answer. */
export const ANSWERABLE: ReplyKind[] = ["interested", "question", "later", "wrong_person"];

const SortSchema = z.object({
  replies: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(Object.keys(REPLY_KINDS) as [ReplyKind, ...ReplyKind[]]),
      summary: z.string().describe("What they said, in under 15 words"),
      draft: z.string().describe("A suggested answer under 80 words for interested, question, later and wrong_person replies; empty string otherwise"),
    }),
  ),
});

export type ReplyToSort = { id: string; from: string; subject: string; text: string };

export async function sortReplies(replies: ReplyToSort[], context: { company: string; senderName: string; approvedClaims: string[]; bookingLink: string }): Promise<{ sorted: { id: string; kind: ReplyKind; summary: string; draft: string | null }[]; usage: Usage }> {
  const prompt = `These are replies to cold emails from ${context.company}. Sort each one and suggest an answer where it's worth answering.

Kinds: interested (wants to talk or learn more), question (asks something before deciding), later (not now, maybe another time), not_interested (says no), stop (asks not to be emailed again, or to unsubscribe, or is angry), out_of_office (automatic away message), wrong_person (not them; maybe names someone else), other.

When unsure between not_interested and stop, choose stop.

Answers: short and warm, signed "${context.senderName || "the sender"}". Only state facts from this list:
${context.approvedClaims.length ? context.approvedClaims.map((claim) => `- ${claim}`).join("\n") : "- (none: don't state facts, just answer kindly and offer to talk)"}
${context.bookingLink ? `For interested replies, offer this booking link: ${context.bookingLink}` : "For interested replies, suggest two times next week to talk."}
For wrong_person replies, thank them and ask who the right person is, or say you'll contact the person they named.
For later replies, say thanks and ask when would be better.

Replies:
${replies.map((reply) => `--- id: ${reply.id}\nFrom: ${reply.from}\nSubject: ${reply.subject}\n${reply.text.slice(0, 1200)}`).join("\n\n")}`;

  const { data, usage } = await generate({ schema: SortSchema, name: "sorted_replies", system: "You sort email replies for a small business and draft kind, brief answers. Never invent facts.", prompt, effort: "low", maxTokens: 4000 });
  const known = new Set(replies.map((reply) => reply.id));
  const sorted = data.replies
    .filter((reply) => known.has(reply.id))
    .map((reply) => ({ id: reply.id, kind: reply.kind, summary: reply.summary.trim().slice(0, 200), draft: ANSWERABLE.includes(reply.kind) && reply.draft.trim() ? reply.draft.trim().slice(0, 2000) : null }));
  return { sorted, usage };
}
