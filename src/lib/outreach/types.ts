/** Shared shapes for email outreach. No imports, so tests can load it. */

/** Someone to email. From Apollo (verified emails only) or the person's own list. */
export type Prospect = {
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  website: string;
  title: string;
  source: "apollo" | "list";
};

/**
 * One email in the sequence. waitDays: days after the previous email (0 for
 * the first). The first email may carry a version B: Instantly sends both
 * and then more of whichever gets more replies.
 */
export type OutreachEmail = { subject: string; body: string; waitDays: number; versionB?: { subject: string; body: string } | null };

/** The facts the emails rely on, and any that aren't approved. */
export type EmailFacts = { claimsUsed: string[]; unapproved: string[] };

export type OutreachSettings = { senderName: string; postalAddress: string; bookingLink: string; doNotEmail: string[] };

export type OutreachDraft = { id: string | null; name: string; people: Prospect[]; emails: OutreachEmail[]; facts: EmailFacts };

export type WrittenEmails = { mode: "live" | "example"; emails: OutreachEmail[]; facts: EmailFacts; usage?: { model: string; costUsd: number } };

/** A sending mailbox in Instantly. ready: connected and warming up normally. */
export type Mailbox = { email: string; ready: boolean; warmupScore: number | null; problem: string | null };

export type CampaignStatus = "draft" | "sending" | "paused" | "finished" | "failed";

export type CampaignStats = {
  people: number;
  contacted: number;
  sent: number;
  replies: number;
  bounced: number;
  unsubscribed: number;
  /** Instantly's own state, when it has stopped sending for a reason. */
  problem: string | null;
};

export type ReplyKind = "interested" | "question" | "later" | "not_interested" | "stop" | "out_of_office" | "wrong_person" | "other";

export type SortedReply = {
  id: string;
  from: string;
  subject: string;
  text: string;
  receivedAt: string;
  mailbox: string;
  kind: ReplyKind;
  summary: string;
  /** A suggested answer, for replies worth answering. */
  draft: string | null;
  answered: boolean;
  /** For "not now" replies: the day they said to write again (YYYY-MM-DD), when they gave one. */
  followUpOn?: string | null;
};

/** A meeting booked through Cal.com by someone this campaign emailed. */
export type Meeting = { id: string; email: string; start: string; status: string; title: string };

/** How each version of the first email is doing. version: "A", "B"… */
export type VersionStats = { version: string; sent: number; replies: number };

export type OutreachCampaign = {
  id: string;
  name: string;
  status: CampaignStatus;
  instantlyId: string | null;
  peopleCount: number;
  senders: string[];
  dailyLimit: number | null;
  timezone: string | null;
  emails: OutreachEmail[];
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  stats: CampaignStats | null;
  replies: SortedReply[];
  meetings: Meeting[];
  /** Only for campaigns whose first email has a version B. */
  versions?: VersionStats[] | null;
};

/** Apollo search filters, as the person sets them on screen. */
export type PeopleFilters = {
  titles: string[];
  seniorities: string[];
  locations: string[];
  sizes: string[];
  keywords: string;
};

/** A search result before its email is looked up (Apollo hides the surname until then). */
export type FoundPerson = { id: string; firstName: string; lastName: string; title: string; company: string; hasEmail: boolean };
