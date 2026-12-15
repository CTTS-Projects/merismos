import { normalCdf } from "../pages/rules.ts";

/**
 * Follow-up emails for new leads: the rules that need no database or AI.
 * Pure, so tested.
 */

export type FlowStep = { day: number; subject: string; body: string };
export type FlowStatus = "draft" | "on" | "off";

export const MAX_STEPS = 5;
export const MAX_DAY = 60;

/** Tidies the steps from the editor: days in order, text trimmed. Returns them, or what's wrong. */
export function cleanSteps(input: { day: unknown; subject: unknown; body: unknown }[]): FlowStep[] | string {
  if (input.length === 0) return "Add at least one email.";
  if (input.length > MAX_STEPS) return `Up to ${MAX_STEPS} emails.`;
  const steps: FlowStep[] = [];
  for (const [index, raw] of input.entries()) {
    const day = Math.round(Number(raw.day));
    const subject = String(raw.subject ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    const body = String(raw.body ?? "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 3000);
    const label = `Email ${index + 1}`;
    if (!Number.isFinite(day) || day < 0 || day > MAX_DAY) return `${label}: the day must be between 0 and ${MAX_DAY}.`;
    if (index > 0 && day <= steps[index - 1].day) return `${label} must go out later than email ${index}.`;
    if (subject.length < 3) return `${label} needs a subject.`;
    if (body.length < 20) return `${label} needs a few sentences.`;
    steps.push({ day, subject, body });
  }
  return steps;
}

/** The lead's first name, or "there" ("Hi there"). */
export function firstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0]?.replace(/[^\p{L}'-]/gu, "") ?? "";
  return first.length >= 2 && first.length <= 30 ? first.charAt(0).toUpperCase() + first.slice(1) : "there";
}

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One email for one lead: {name} filled in, and a footer saying why they got it and how to stop. */
export function renderEmail(step: FlowStep, lead: { name: string | null }, business: string, unsubscribeUrl: string): { subject: string; text: string; html: string } {
  const fill = (text: string) => text.replace(/\{name\}/gi, firstName(lead.name));
  const subject = fill(step.subject).replace(/[\r\n]+/g, " ");
  const body = fill(step.body);
  const footer = `You're getting this because you left your details with ${business}. Don't want these emails? Unsubscribe: ${unsubscribeUrl}`;
  const paragraphs = body.split(/\n\n+/).map((part) => `<p style="margin:0 0 14px">${escapeHtml(part).replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.55;color:#1a1a1a;max-width:560px">${paragraphs}<p style="margin:28px 0 0;font-size:12px;color:#777">You&rsquo;re getting this because you left your details with ${escapeHtml(business)}. <a href="${escapeHtml(unsubscribeUrl)}" style="color:#777">Unsubscribe</a></p></div>`;
  return { subject, text: `${body}\n\n--\n${footer}`, html };
}

/** When the next email is due: counted from when the lead arrived. Null when the sequence is finished. */
export function nextSendAt(arrivedAt: Date, steps: FlowStep[], nextIndex: number): Date | null {
  const step = steps[nextIndex];
  if (!step) return null;
  return new Date(arrivedAt.getTime() + step.day * 24 * 60 * 60 * 1000);
}

export type GroupStats = { people: number; customers: number };

export type FlowVerdict = { state: "early" | "better" | "worse" | "even"; message: string; rates: { emails: number; holdout: number } };

export const MIN_HOLDOUT = 30;
export const MIN_CUSTOMERS = 10;

/** Whether the emails make more leads into customers than sending nothing (two-proportion test at 95%). */
export function compareGroups(emails: GroupStats, holdout: GroupStats): FlowVerdict {
  const rate = (group: GroupStats) => (group.people ? Math.min(1, group.customers / group.people) : 0);
  const rates = { emails: rate(emails), holdout: rate(holdout) };
  const pct = (value: number) => `${(value * 100).toFixed(1)}%`;
  const needPeople = Math.max(0, MIN_HOLDOUT - holdout.people);
  const needCustomers = Math.max(0, MIN_CUSTOMERS - (emails.customers + holdout.customers));
  if (needPeople > 0 || needCustomers > 0) {
    const parts = [needPeople > 0 ? `${needPeople} more lead${needPeople === 1 ? "" : "s"} in the group that gets no emails (about ${needPeople * 10} new leads)` : null, needCustomers > 0 ? `${needCustomers} more customer${needCustomers === 1 ? "" : "s"}` : null].filter(Boolean);
    return { state: "early", rates, message: `Too early to tell. Wait for ${parts.join(" and ")}.` };
  }
  const pooled = (emails.customers + holdout.customers) / (emails.people + holdout.people);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / emails.people + 1 / holdout.people));
  const z = se > 0 ? (rates.emails - rates.holdout) / se : 0;
  const sure = 1 - 2 * (1 - normalCdf(Math.abs(z)));
  const line = `${pct(rates.emails)} of leads who got the emails became customers, against ${pct(rates.holdout)} of those who didn't.`;
  if (sure >= 0.95 && z > 0) return { state: "better", rates, message: `The emails work. ${line}` };
  if (sure >= 0.95 && z < 0) return { state: "worse", rates, message: `The emails seem to put people off. ${line} Try gentler emails, or fewer.` };
  return { state: "even", rates, message: `No clear difference yet. ${line}` };
}
