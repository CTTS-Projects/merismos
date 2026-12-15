import type { Decision } from "../ads/decisions.ts";
import type { CampaignStats, ReplyKind } from "../outreach/types.ts";

/**
 * The agent's rules: what it may do by itself, what it must ask about first,
 * and the limits it always keeps. Every rule starts as "ask me"; the person
 * switches one to "on its own" once they trust it. Pure, so it can be tested
 * without accounts.
 */

export type Mode = "off" | "ask" | "auto";
export type Area = "ads" | "outreach";
/** Where a rule shows on the Agent page: with outreach, with ads, or with how it keeps you posted. */
export type RuleGroup = Area | "notes";

export type RuleId =
  | "answer_interested"
  | "answer_question"
  | "answer_later"
  | "answer_wrong_person"
  | "follow_up_later"
  | "pause_unhealthy"
  | "ads_pause"
  | "ads_scale"
  | "ads_resume"
  | "ads_revise"
  | "hubspot_add"
  | "post_to_chat";

export type Rule = { area: RuleGroup; label: string; detail: string; modes: Mode[]; start: Mode; modeLabels?: Partial<Record<Mode, string>> };

export const RULES: Record<RuleId, Rule> = {
  answer_interested: {
    area: "outreach",
    label: "Answer people who are interested",
    detail: "A short, warm answer with your booking link, from the mailbox they wrote to.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  answer_question: {
    area: "outreach",
    label: "Answer questions",
    detail: "Only with facts you approved in Your business. It never makes up prices or promises.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  answer_later: {
    area: "outreach",
    label: "Reply to “not now”",
    detail: "Thanks them, and says when you'll be in touch or asks when is better.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  answer_wrong_person: {
    area: "outreach",
    label: "Reply to “wrong person”",
    detail: "Thanks them and asks who to speak to instead.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  follow_up_later: {
    area: "outreach",
    label: "Write again when they said to",
    detail: "“Try me in March” gets a short note in March. With no date given, it waits 30 days.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  pause_unhealthy: {
    area: "outreach",
    label: "Pause a campaign that's hurting your mailboxes",
    detail: "After 30 emails: more than 3% bounced, or more than 2% asked to stop.",
    modes: ["ask", "auto"],
    start: "auto",
  },
  ads_pause: {
    area: "ads",
    label: "Pause campaigns that waste money",
    detail: "Spending with no results, or costing 3 times your average per result. At most 3 a day.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  ads_scale: {
    area: "ads",
    label: "Give winners 20% more",
    detail: "Your cheapest results, with at least 3 of them. Once every 3 days per campaign, at most 2 campaigns a day.",
    modes: ["off", "ask", "auto"],
    start: "ask",
  },
  ads_resume: {
    area: "ads",
    label: "Turn back on paused campaigns that worked",
    detail: "Ones that got results cheaply before they were paused. Always asks first.",
    modes: ["off", "ask"],
    start: "ask",
  },
  ads_revise: {
    area: "ads",
    label: "Tell you when ads need new wording",
    detail: "When people have seen them too often, stopped clicking, or results got expensive.",
    modes: ["off", "ask"],
    start: "ask",
  },
  hubspot_add: {
    area: "outreach",
    label: "Add interested people to HubSpot",
    detail: "When someone replies interested or books a meeting, they're added to your HubSpot contacts with their name and company. Needs HubSpot connected with permission to add contacts.",
    modes: ["off", "auto"],
    start: "auto",
    modeLabels: { auto: "On" },
  },
  post_to_chat: {
    area: "notes",
    label: "Post its note to your chat channels",
    detail: "The same note as the email, to the Slack, Teams or Google Chat channels your weekly summary goes to.",
    modes: ["off", "auto"],
    start: "auto",
    modeLabels: { auto: "On" },
  },
};

export const RULE_IDS = Object.keys(RULES) as RuleId[];

export const MODE_LABELS: Record<Mode, string> = { off: "Off", ask: "Ask me", auto: "On its own" };

export function modeLabel(id: RuleId, mode: Mode): string {
  return RULES[id].modeLabels?.[mode] ?? MODE_LABELS[mode];
}

/** Limits the agent keeps whatever the rules say. */
export const CAPS = {
  autoAnswersPerDay: 20,
  adPausesPerDay: 3,
  adRaisesPerDay: 2,
  raiseCooldownDays: 3,
  /** After you dismiss something, the agent doesn't bring it up again for this long. */
  quietDaysAfterDismiss: 7,
  /** "Not now" with no date: write again after this many days. */
  followUpDefaultDays: 30,
  /** Replies are read again on a visit when the last read is older than this. */
  visitRefreshMinutes: 30,
};

export type Rules = Record<RuleId, Mode>;

export function defaultRules(): Rules {
  return Object.fromEntries(RULE_IDS.map((id) => [id, RULES[id].start])) as Rules;
}

/** Saved rules on top of the defaults; anything unknown or not allowed is ignored. */
export function parseRules(raw: unknown): Rules {
  const rules = defaultRules();
  if (!raw || typeof raw !== "object") return rules;
  for (const [id, mode] of Object.entries(raw as Record<string, unknown>)) {
    if (id in RULES && RULES[id as RuleId].modes.includes(mode as Mode)) rules[id as RuleId] = mode as Mode;
  }
  return rules;
}

// --- Outreach ------------------------------------------------------------------

const ANSWER_RULES: Partial<Record<ReplyKind, RuleId>> = {
  interested: "answer_interested",
  question: "answer_question",
  later: "answer_later",
  wrong_person: "answer_wrong_person",
};

/** Which rule covers answering this kind of reply, if any. */
export function answerRule(kind: ReplyKind): RuleId | null {
  return ANSWER_RULES[kind] ?? null;
}

/** Why a running campaign should be paused, or null. Needs 30 emails before judging. */
export function healthProblem(stats: Pick<CampaignStats, "contacted" | "bounced" | "unsubscribed">): string | null {
  if (stats.contacted < 30) return null;
  const bounced = stats.bounced / stats.contacted;
  const stopped = stats.unsubscribed / stats.contacted;
  if (bounced > 0.03) return `${Math.round(bounced * 100)}% of emails bounced. Above 3% hurts every mailbox you send from.`;
  if (stopped > 0.02) return `${Math.round(stopped * 100)}% asked to stop. The list or the first email is off.`;
  return null;
}

/**
 * When to write again after a "not now". The AI reads a date from the reply
 * ("in March" → 2027-03-01); a date that's missing, in the past or more than
 * a year away falls back to 30 days from the reply.
 */
export function followUpDate(suggested: string | null | undefined, receivedAt: string, now: Date): string {
  const received = Date.parse(receivedAt);
  const base = Number.isFinite(received) ? received : now.getTime();
  const fallback = new Date(base + CAPS.followUpDefaultDays * 86_400_000);
  if (suggested && /^\d{4}-\d{2}-\d{2}$/.test(suggested)) {
    const date = Date.parse(`${suggested}T09:00:00Z`);
    if (Number.isFinite(date) && date > now.getTime() && date < now.getTime() + 366 * 86_400_000) return new Date(date).toISOString();
  }
  return (fallback.getTime() > now.getTime() ? fallback : new Date(now.getTime() + 86_400_000)).toISOString();
}

// --- Ads -------------------------------------------------------------------------

export type AdChange =
  | { type: "pause" }
  | { type: "resume" }
  | { type: "budget"; from: number; to: number }
  | { type: "revise"; problem: string };

export type AdTask = { rule: RuleId; kind: "ads_pause" | "ads_scale" | "ads_resume" | "ads_revise"; title: string; reason: string; change: AdChange };

/** The task a campaign decision becomes, if it asks for anything. */
export function adTask(decision: Decision, platformName: string): AdTask | null {
  const action = decision.action;
  if (!action) return null;
  const reason = [decision.headline, ...decision.reasons].join(" ");
  const name = `“${decision.campaignName}”`;
  if (action.type === "pause" && decision.verdict === "pause") return { rule: "ads_pause", kind: "ads_pause", title: `Pause ${name} on ${platformName}`, reason, change: { type: "pause" } };
  if (action.type === "budget") return { rule: "ads_scale", kind: "ads_scale", title: `Raise ${name} on ${platformName} to ${action.to} a day`, reason, change: { type: "budget", from: action.from, to: action.to } };
  if (action.type === "resume") return { rule: "ads_resume", kind: "ads_resume", title: `Turn ${name} on ${platformName} back on`, reason, change: { type: "resume" } };
  if (action.type === "revise") return { rule: "ads_revise", kind: "ads_revise", title: `Write new ads for ${name} on ${platformName}`, reason, change: { type: "revise", problem: action.problem } };
  return null;
}

/** A budget raise is safe only within 20%, and only if the last one was long enough ago. */
export function raiseAllowed(change: { from: number; to: number }, lastRaisedAt: string | null, now: Date): { ok: true } | { ok: false; why: string } {
  if (!(change.from > 0) || change.to <= change.from) return { ok: false, why: "Only raises are done on their own." };
  if (change.to > change.from * 1.2 + 0.01) return { ok: false, why: "More than 20% at once needs your yes." };
  if (lastRaisedAt && now.getTime() - Date.parse(lastRaisedAt) < CAPS.raiseCooldownDays * 86_400_000) {
    return { ok: false, why: `Raised less than ${CAPS.raiseCooldownDays} days ago; the platform needs time to settle.` };
  }
  return { ok: true };
}

// --- Keys, so nothing is asked twice ---------------------------------------------

export const taskKeys = {
  answer: (campaignId: string, replyId: string) => `outreach:answer:${campaignId}:${replyId}`,
  followUp: (campaignId: string, replyId: string) => `outreach:follow_up:${campaignId}:${replyId}`,
  pauseCampaign: (campaignId: string) => `outreach:pause:${campaignId}`,
  meeting: (campaignId: string, bookingId: string) => `outreach:meeting:${campaignId}:${bookingId}`,
  ads: (platform: string, campaignId: string, kind: string) => `ads:${kind}:${platform}:${campaignId}`,
};

/** True when the same thing was dismissed recently, so the agent stays quiet about it. */
export function recentlyDismissed(dismissedAt: string | null | undefined, now: Date): boolean {
  if (!dismissedAt) return false;
  return now.getTime() - Date.parse(dismissedAt) < CAPS.quietDaysAfterDismiss * 86_400_000;
}

/** The start of today in UTC, for counting what the agent did today. */
export function startOfDay(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

// --- What it tells you -----------------------------------------------------------

export type RunSummary = {
  at: string;
  trigger: "schedule" | "manual" | "visit";
  /** Things it did on its own, as plain sentences. */
  done: string[];
  /** New things waiting for a yes or no. */
  asked: string[];
  /** What it couldn't do, and why. */
  problems: string[];
  waiting: number;
};

export function emptySummary(trigger: RunSummary["trigger"], now: Date): RunSummary {
  return { at: now.toISOString(), trigger, done: [], asked: [], problems: [], waiting: 0 };
}

/**
 * Worth an email: it did something, something new needs a yes, or a problem
 * appeared that the last run didn't have (the same failure isn't repeated
 * twice a day).
 */
export function worthTelling(summary: RunSummary, previous?: RunSummary | null): boolean {
  if (summary.done.length > 0 || summary.asked.length > 0) return true;
  const before = new Set(previous?.problems ?? []);
  return summary.problems.some((problem) => !before.has(problem));
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The same note for Slack, Teams or Google Chat: a title, short sections and a link. */
export type DigestNotice = { title: string; sections: { title: string; lines: string[] }[]; link: string; linkLabel: string };

export function digestNotice(workspace: string, summary: RunSummary, appUrl: string): DigestNotice {
  const sections = [
    { title: "Waiting for you", lines: summary.asked.slice(0, 10) },
    { title: "Done on its own", lines: summary.done.slice(0, 10) },
    { title: "Couldn't do", lines: summary.problems.slice(0, 5) },
  ].filter((section) => section.lines.length > 0);
  return { title: `Merismos agent · ${workspace}`, sections, link: `${appUrl.replace(/\/$/, "")}/agent`, linkLabel: "Open the agent" };
}

/** The email after a scheduled run: what it did, what needs a yes, what went wrong. */
export function digestEmail(workspace: string, summary: RunSummary, appUrl: string): { subject: string; text: string; html: string } {
  const counts = [summary.asked.length ? `${summary.asked.length} waiting for you` : "", summary.done.length ? `${summary.done.length} done` : ""].filter(Boolean).join(", ");
  const subject = summary.asked.length ? `${workspace}: ${counts}` : summary.done.length ? `${workspace}: the agent did ${summary.done.length} thing${summary.done.length === 1 ? "" : "s"}` : `${workspace}: the agent needs a hand`;
  const link = `${appUrl.replace(/\/$/, "")}/agent`;
  const block = (title: string, lines: string[]) => (lines.length ? { text: `${title}\n${lines.map((line) => `- ${line}`).join("\n")}`, html: `<h3 style="font-size:15px;margin:20px 0 8px">${escapeHtml(title)}</h3><ul style="margin:0;padding-left:20px">${lines.map((line) => `<li style="margin:0 0 6px">${escapeHtml(line)}</li>`).join("")}</ul>` } : null);
  const blocks = [block("Waiting for you", summary.asked.slice(0, 15)), block("Done on its own", summary.done.slice(0, 15)), block("Couldn't do", summary.problems.slice(0, 10))].filter((item): item is { text: string; html: string } => item !== null);
  const text = [`Your Merismos agent, for ${workspace}.`, "", ...blocks.map((item) => item.text), "", `Open it: ${link}`].join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1b1512;font-size:15px;line-height:1.5;max-width:560px">
<p style="margin:0 0 4px">Your Merismos agent, for <strong>${escapeHtml(workspace)}</strong>.</p>
${blocks.map((item) => item.html).join("\n")}
<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#b5321e;color:#fff;padding:10px 16px;text-decoration:none;font-weight:600">Open the agent</a></p>
<p style="color:#6b625d;font-size:13px;margin:0">You get this because you own or edit this workspace. Change what the agent may do on its own, or stop it, on the Agent page.</p>
</div>`;
  return { subject, text, html };
}
