import type { Mailbox, OutreachEmail, OutreachSettings, Prospect } from "./types.ts";

/**
 * The rules every outreach campaign passes before anything is sent, and the
 * small pieces that turn what's on screen into what Instantly sends. Pure, so
 * it's tested and runs the same on screen and on the server.
 */

export const MAX_PEOPLE = 500;
export const MAX_EMAILS = 3;
/** People whose email is looked up in one go (Apollo credits). */
export const MAX_LOOKUP = 50;
export const PER_MAILBOX = [10, 20, 30] as const;
export const DEFAULT_PER_MAILBOX = 20;

/** Merge fields Instantly fills in for each person. Anything else would go out as typed. */
export const PLACEHOLDERS = ["firstName", "lastName", "companyName"] as const;

/** Every email ends with this line, so anyone can stop the emails with one word. */
export const OPT_OUT_LINE = "If you'd rather not hear from me, reply \"no\" and I won't email you again.";

/**
 * Time zones people pick from, mapped to values Instantly accepts. Instantly
 * only takes its own fixed list, which names one city per zone (so US
 * Pacific is America/Dawson, the UK is Europe/Isle_of_Man).
 */
export const TIMEZONES = [
  { value: "America/Detroit", label: "US Eastern (New York)" },
  { value: "America/Chicago", label: "US Central (Chicago)" },
  { value: "America/Boise", label: "US Mountain (Denver)" },
  { value: "America/Dawson", label: "US Pacific (Los Angeles)" },
  { value: "America/Sao_Paulo", label: "Brazil (São Paulo)" },
  { value: "Europe/Isle_of_Man", label: "UK and Ireland (London)" },
  { value: "Europe/Belgrade", label: "Central Europe (Berlin, Paris)" },
  { value: "Europe/Helsinki", label: "Eastern Europe (Helsinki)" },
  { value: "Africa/Algiers", label: "West Africa (Lagos)" },
  { value: "Africa/Blantyre", label: "South Africa (Johannesburg)" },
  { value: "Africa/Addis_Ababa", label: "East Africa (Nairobi)" },
  { value: "Asia/Dubai", label: "Gulf (Dubai)" },
  { value: "Asia/Kolkata", label: "India" },
  { value: "Asia/Hong_Kong", label: "Singapore and Hong Kong" },
  { value: "Australia/Melbourne", label: "Australia (Sydney)" },
  { value: "Pacific/Auckland", label: "New Zealand" },
] as const;

export type TimezoneValue = (typeof TIMEZONES)[number]["value"];

/** Monday to Friday. Instantly numbers days from Sunday (0), like JavaScript. */
export const WEEKDAYS = { "0": false, "1": true, "2": true, "3": true, "4": true, "5": true, "6": false } as const;

export const SENIORITIES = [
  { value: "owner", label: "Owner" },
  { value: "founder", label: "Founder" },
  { value: "c_suite", label: "C-suite" },
  { value: "partner", label: "Partner" },
  { value: "vp", label: "VP" },
  { value: "head", label: "Head of" },
  { value: "director", label: "Director" },
  { value: "manager", label: "Manager" },
] as const;

export const COMPANY_SIZES = [
  { value: "1,10", label: "1–10" },
  { value: "11,50", label: "11–50" },
  { value: "51,200", label: "51–200" },
  { value: "201,500", label: "201–500" },
  { value: "501,1000", label: "501–1,000" },
  { value: "1001,10000", label: "1,001–10,000" },
  { value: "10001,1000000", label: "10,000+" },
] as const;

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/i;
const DOMAIN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

export function normaliseEmail(value: string): string | null {
  const email = value.trim().replace(/^mailto:/i, "").toLowerCase();
  return EMAIL.test(email) ? email : null;
}

export function domainOf(email: string): string {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

/** A website or address down to its bare domain: "https://www.acme.com/about" → "acme.com". */
export function bareDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
}

/** The do-not-email list from what was typed: emails and whole domains, one per line or comma. */
export function parseDoNotEmail(text: string): { entries: string[]; invalid: string[] } {
  const entries = new Set<string>();
  const invalid: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const value = raw.trim();
    if (!value) continue;
    const email = normaliseEmail(value);
    if (email) {
      entries.add(email);
      continue;
    }
    const domain = bareDomain(value.replace(/^@/, ""));
    if (DOMAIN.test(domain)) entries.add(domain);
    else invalid.push(value.slice(0, 80));
  }
  return { entries: [...entries], invalid };
}

export function isBlocked(email: string, doNotEmail: string[]): boolean {
  const domain = domainOf(email);
  return doNotEmail.some((entry) => (entry.includes("@") ? entry === email : domain === entry || domain.endsWith(`.${entry}`)));
}

/** One CSV line into cells, allowing "quoted, values". */
function cells(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else quoted = !quoted;
    } else if ((char === "," || char === ";" || char === "\t") && !quoted) {
      out.push(current.trim());
      current = "";
    } else current += char;
  }
  out.push(current.trim());
  return out;
}

const COLUMNS: Record<keyof Omit<Prospect, "source">, string[]> = {
  email: ["email", "email address", "e-mail", "work email"],
  firstName: ["first name", "firstname", "first_name", "first"],
  lastName: ["last name", "lastname", "last_name", "surname", "last"],
  company: ["company", "company name", "company_name", "organization", "organisation", "account"],
  website: ["website", "domain", "url", "company website", "company domain"],
  title: ["title", "job title", "job_title", "position", "role"],
};

/**
 * People from a pasted list or CSV. With a header row, columns are matched
 * by name (email, first name, company…). Without one, any email on a line is
 * used. Emails only; nothing else is required.
 */
export function parseList(text: string): { people: Prospect[]; skipped: number } {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length === 0) return { people: [], skipped: 0 };
  const header = cells(lines[0]).map((cell) => cell.toLowerCase().replace(/\s+/g, " "));
  const find = (names: string[]) => header.findIndex((cell) => names.includes(cell));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, names]) => [key, find(names)])) as Record<keyof typeof COLUMNS, number>;
  const nameColumn = header.findIndex((cell) => cell === "name" || cell === "full name");
  const hasHeader = at.email >= 0;

  const people: Prospect[] = [];
  let skipped = 0;
  for (const line of hasHeader ? lines.slice(1) : lines) {
    const row = cells(line);
    const email = hasHeader ? normaliseEmail(row[at.email] ?? "") : normaliseEmail(line.match(/[^\s<>"',;:()]+@[^\s<>"',;:()]+\.[a-z]{2,}/i)?.[0] ?? "");
    if (!email) {
      skipped += 1;
      continue;
    }
    const pick = (key: keyof typeof COLUMNS) => (hasHeader && at[key] >= 0 ? (row[at[key]] ?? "").slice(0, 120) : "");
    let firstName = pick("firstName");
    let lastName = pick("lastName");
    if (!firstName && nameColumn >= 0) {
      const [first = "", ...rest] = (row[nameColumn] ?? "").split(/\s+/);
      firstName = first.slice(0, 60);
      lastName = rest.join(" ").slice(0, 60);
    }
    people.push({ email, firstName, lastName, company: pick("company"), website: bareDomain(pick("website")), title: pick("title"), source: "list" });
  }
  return { people, skipped };
}

/** Removes repeats, the do-not-email list and the business's own addresses. Keeps the order. */
export function cleanPeople(people: Prospect[], options: { doNotEmail: string[]; ownDomain?: string }): { people: Prospect[]; duplicates: number; blocked: number } {
  const seen = new Set<string>();
  const own = options.ownDomain ? bareDomain(options.ownDomain) : "";
  const kept: Prospect[] = [];
  let duplicates = 0;
  let blocked = 0;
  for (const person of people) {
    const email = person.email.toLowerCase();
    if (seen.has(email)) {
      duplicates += 1;
      continue;
    }
    seen.add(email);
    if (isBlocked(email, options.doNotEmail) || (own && domainOf(email) === own)) {
      blocked += 1;
      continue;
    }
    kept.push({ ...person, email });
  }
  return { people: kept, duplicates, blocked };
}

/** Placeholders in the text that Instantly wouldn't fill in, e.g. {{city}}. */
export function unknownPlaceholders(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)) {
    if (!(PLACEHOLDERS as readonly string[]).includes(match[1])) found.add(`{{${match[1]}}}`);
  }
  return [...found];
}

/** Who it's from and how to stop it: added under every email. */
export function footer(settings: Pick<OutreachSettings, "senderName" | "postalAddress">, company: string): string {
  const from = [settings.senderName.trim(), [company.trim(), settings.postalAddress.trim()].filter(Boolean).join(", ")].filter(Boolean);
  return [...from, "", OPT_OUT_LINE].join("\n").trim();
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Plain text into the HTML Instantly sends: escaped, line breaks kept, placeholders untouched. */
export function toHtml(text: string): string {
  return escapeHtml(text.trim()).replace(/\r?\n/g, "<br/>");
}

/**
 * The sequence in Instantly's shape. Instantly's delay is the wait before the
 * NEXT email, so each step carries the following email's waitDays. A
 * follow-up with no subject goes in the same thread as a reply.
 */
export function sequenceSteps(emails: OutreachEmail[], signOff: string) {
  return emails.map((email, index) => ({
    type: "email" as const,
    delay: emails[index + 1]?.waitDays ?? 0,
    delay_unit: "days" as const,
    variants: [
      { subject: email.subject.trim(), body: toHtml(`${email.body.trim()}\n\n${signOff}`) },
      ...(index === 0 && hasVersionB(email) ? [{ subject: email.versionB!.subject.trim(), body: toHtml(`${email.versionB!.body.trim()}\n\n${signOff}`) }] : []),
    ],
  }));
}

/** A version B worth sending: it has a subject and a body. */
export function hasVersionB(email: OutreachEmail | undefined): boolean {
  return Boolean(email?.versionB && email.versionB.subject.trim() && email.versionB.body.trim());
}

export type CheckItem = { key: string; label: string; ok: boolean; blocking: boolean; detail?: string };

export type StartInput = {
  instantlyConnected: boolean;
  mailboxes: Mailbox[];
  senders: string[];
  people: number;
  emails: OutreachEmail[];
  settings: Pick<OutreachSettings, "senderName" | "postalAddress">;
  unapproved: string[];
  confirmed: boolean;
};

/** Everything that must be true before the first email goes out. */
export function startChecks(input: StartInput): CheckItem[] {
  const picked = input.mailboxes.filter((mailbox) => input.senders.includes(mailbox.email));
  const notReady = picked.filter((mailbox) => !mailbox.ready);
  const cold = picked.filter((mailbox) => mailbox.ready && mailbox.warmupScore !== null && mailbox.warmupScore < 90);
  const written = input.emails.filter((email) => email.body.trim());
  const placeholders = [...new Set(input.emails.flatMap((email) => unknownPlaceholders(`${email.subject} ${email.body} ${email.versionB?.subject ?? ""} ${email.versionB?.body ?? ""}`)))];
  const halfB = Boolean(input.emails[0]?.versionB) && !hasVersionB(input.emails[0]) && Boolean(`${input.emails[0]?.versionB?.subject ?? ""}${input.emails[0]?.versionB?.body ?? ""}`.trim());
  const noSubject = !input.emails[0]?.subject.trim();

  return [
    { key: "instantly", label: "Instantly is connected", ok: input.instantlyConnected, blocking: true, detail: input.instantlyConnected ? undefined : "Connect Instantly above. Emails go out from your own mailboxes there." },
    {
      key: "mailboxes",
      label: picked.length ? `Sending from ${picked.length} mailbox${picked.length === 1 ? "" : "es"}` : "Pick a mailbox to send from",
      ok: picked.length > 0 && notReady.length === 0,
      blocking: true,
      detail: notReady.length ? `${notReady.map((mailbox) => mailbox.email).join(", ")} can't send right now. Fix ${notReady.length === 1 ? "it" : "them"} in Instantly or untick ${notReady.length === 1 ? "it" : "them"}.` : undefined,
    },
    {
      key: "warmup",
      label: cold.length ? "Some mailboxes are still warming up" : "Mailboxes are warmed up",
      ok: cold.length === 0,
      blocking: false,
      detail: cold.length ? `${cold.map((mailbox) => `${mailbox.email} (${mailbox.warmupScore})`).join(", ")}. Below 90, more emails land in spam. Keep to 10 a day until the score rises.` : undefined,
    },
    { key: "people", label: input.people ? `${input.people} ${input.people === 1 ? "person" : "people"} to email` : "Add people to email", ok: input.people > 0 && input.people <= MAX_PEOPLE, blocking: true, detail: input.people > MAX_PEOPLE ? `Up to ${MAX_PEOPLE} people per campaign.` : undefined },
    {
      key: "emails",
      label: written.length ? `${written.length} email${written.length === 1 ? "" : "s"} written` : "Write the emails",
      ok: written.length > 0 && !noSubject && placeholders.length === 0 && !halfB,
      blocking: true,
      detail: noSubject && written.length ? "The first email needs a subject." : placeholders.length ? `${placeholders.join(", ")} won't be filled in. Use {{firstName}}, {{lastName}} or {{companyName}}.` : halfB ? "Version B needs both a subject and a body, or remove it." : undefined,
    },
    {
      key: "sender",
      label: "Your name and postal address are on every email",
      ok: Boolean(input.settings.senderName.trim() && input.settings.postalAddress.trim()),
      blocking: true,
      detail: input.settings.senderName.trim() && input.settings.postalAddress.trim() ? undefined : "The law in the US, UK and EU asks for who's sending and where you are. Add both below.",
    },
    {
      key: "facts",
      label: input.unapproved.length ? "The emails say something you haven't approved" : "Only approved facts",
      ok: input.unapproved.length === 0,
      blocking: false,
      detail: input.unapproved.length ? `${input.unapproved.join("; ")}. Approve it in Your business or change the email.` : undefined,
    },
    { key: "confirmed", label: "You're allowed to email these people", ok: input.confirmed, blocking: true, detail: input.confirmed ? undefined : "Tick the box below to confirm." },
  ];
}

export function canStart(checks: CheckItem[]): boolean {
  return checks.every((check) => check.ok || !check.blocking);
}

export type CampaignAdvice = { tone: "act" | "good" | "wait"; text: string };

/**
 * What to do with a running campaign, from its numbers. Bounces first (they
 * hurt every future email from those mailboxes), then requests to stop, then
 * replies once enough people have been emailed to judge.
 */
export function campaignAdvice(stats: { contacted: number; replies: number; bounced: number; unsubscribed: number; problem: string | null }): CampaignAdvice {
  if (stats.problem) return { tone: "act", text: `${stats.problem}. Open Instantly to fix it; nothing sends until then.` };
  const { contacted } = stats;
  if (contacted < 30) return { tone: "wait", text: "Too early to judge. Check again once 30 or more people have been emailed." };
  const bounceRate = stats.bounced / contacted;
  const stopRate = stats.unsubscribed / contacted;
  const replyRate = stats.replies / contacted;
  if (bounceRate > 0.03) return { tone: "act", text: `${Math.round(bounceRate * 100)}% of emails bounced. Pause it: above 3% hurts every mailbox you send from. Use verified emails only.` };
  if (stopRate > 0.02) return { tone: "act", text: `${Math.round(stopRate * 100)}% asked to stop. The list or the first email is off: pause it and pick people closer to your buyer.` };
  if (contacted >= 100 && replyRate < 0.01) return { tone: "act", text: "Under 1% replied after 100 people. Write a new first email or try a different group of people." };
  if (replyRate >= 0.05) return { tone: "good", text: `${Math.round(replyRate * 100)}% replied, which is strong. Keep it going and add more people like these.` };
  return { tone: "good", text: `${(replyRate * 100).toFixed(1)}% replied. Keep it going and answer replies the same day.` };
}
