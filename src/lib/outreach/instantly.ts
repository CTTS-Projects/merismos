import type { CampaignStats, Mailbox, OutreachEmail, VersionStats } from "./types.ts";
import { hasVersionB, sequenceSteps, WEEKDAYS } from "./checks.ts";

/**
 * Instantly API v2: sends from the customer's own mailboxes, with warm-up,
 * bounce protection and unsubscribe headers handled by Instantly. Each
 * workspace uses its own Instantly API key. No imports from "@/", so tests
 * can load it.
 */

const BASE = (process.env.INSTANTLY_BASE_URL ?? "https://api.instantly.ai").replace(/\/$/, "");

export class InstantlyError extends Error {
  /** The key no longer works, so the person needs to connect again. */
  expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

export function describeInstantlyError(status: number, message: string): InstantlyError {
  if (status === 401) return new InstantlyError("Instantly didn't accept the API key. Create a new key in Instantly (Settings → Integrations → API keys) and connect again.", true);
  if (status === 403) return new InstantlyError("This Instantly API key can't do that. Create a key with the \"all:all\" scope and connect again.", true);
  if (status === 402) return new InstantlyError("Instantly says this workspace has no active paid plan. Sending needs one.");
  if (status === 429) return new InstantlyError("Instantly is busy with too many requests. Wait a minute and try again.");
  if (status === 404) return new InstantlyError("Instantly couldn't find that campaign. It may have been deleted in Instantly.");
  return new InstantlyError(`Instantly said: ${message.slice(0, 200) || `error ${status}`}`);
}

async function call<T>(key: string, method: "GET" | "POST", path: string, body?: unknown, query?: URLSearchParams): Promise<T> {
  const url = `${BASE}/api/v2/${path}${query && [...query.keys()].length ? `?${query}` : ""}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new InstantlyError("Couldn't reach Instantly. Check your connection and try again.");
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message = data && typeof data === "object" && "message" in data ? String((data as { message: unknown }).message) : text;
    throw describeInstantlyError(response.status, message);
  }
  return data as T;
}

// --- Mailboxes ----------------------------------------------------------------

type AccountRow = { email: string; status: number; warmup_status: number; stat_warmup_score?: number | null; setup_pending?: boolean };

const ACCOUNT_PROBLEMS: Record<number, string> = {
  2: "Paused in Instantly",
  3: "Paused by Instantly for maintenance",
  [-1]: "Can't connect to the mailbox",
  [-2]: "Too many bounces",
  [-3]: "Sending failed",
};

const WARMUP_PROBLEMS: Record<number, string> = {
  0: "Warm-up is paused",
  [-1]: "Warm-up was stopped by the provider",
  [-2]: "Emails are landing in spam",
  [-3]: "The mailbox was suspended",
};

/** Instantly's account rows as mailboxes, with plain reasons when one can't send. Pure. */
export function toMailboxes(rows: AccountRow[]): Mailbox[] {
  return rows.map((row) => {
    const problem = row.setup_pending ? "Still being set up in Instantly" : row.status !== 1 ? ACCOUNT_PROBLEMS[row.status] ?? "Can't send right now" : row.warmup_status !== 1 ? WARMUP_PROBLEMS[row.warmup_status] ?? "Warm-up isn't running" : null;
    return { email: row.email.toLowerCase(), ready: problem === null, warmupScore: typeof row.stat_warmup_score === "number" ? row.stat_warmup_score : null, problem };
  });
}

/** Every sending mailbox in the workspace (up to 500). Also proves the key works. */
export async function listMailboxes(key: string): Promise<Mailbox[]> {
  const rows: AccountRow[] = [];
  let after: string | undefined;
  for (let page = 0; page < 5; page += 1) {
    const query = new URLSearchParams({ limit: "100" });
    if (after) query.set("starting_after", after);
    const data = await call<{ items: AccountRow[]; next_starting_after?: string }>(key, "GET", "accounts", undefined, query);
    rows.push(...(data.items ?? []));
    if (!data.next_starting_after || (data.items ?? []).length < 100) break;
    after = data.next_starting_after;
  }
  return toMailboxes(rows);
}

// --- Campaigns ----------------------------------------------------------------

export type CampaignSpec = {
  name: string;
  emails: OutreachEmail[];
  signOff: string;
  senders: string[];
  dailyLimit: number;
  timezone: string;
};

/** The body Instantly needs to create the campaign. Tracking is off: it hurts delivery and privacy. Pure. */
export function campaignBody(spec: CampaignSpec) {
  return {
    name: spec.name.slice(0, 200),
    campaign_schedule: { schedules: [{ name: "Weekdays, working hours", timing: { from: "09:00", to: "17:00" }, days: WEEKDAYS, timezone: spec.timezone }] },
    sequences: [{ steps: sequenceSteps(spec.emails, spec.signOff) }],
    email_list: spec.senders,
    daily_limit: spec.dailyLimit,
    stop_on_reply: true,
    stop_on_auto_reply: false,
    stop_for_company: true,
    open_tracking: false,
    link_tracking: false,
    insert_unsubscribe_header: true,
    // With a version B, Instantly sends more of whichever gets more replies.
    ...(hasVersionB(spec.emails[0]) ? { auto_variant_select: { trigger: "reply_rate" } } : {}),
  };
}

/** Creates the campaign in Instantly. It stays a draft until activateCampaign. */
export async function createCampaign(key: string, spec: CampaignSpec): Promise<string> {
  const data = await call<{ id: string }>(key, "POST", "campaigns", campaignBody(spec));
  if (!data?.id) throw new InstantlyError("Instantly didn't return the new campaign.");
  return data.id;
}

export type LeadInput = { email: string; first_name: string; last_name: string; company_name: string; website: string; job_title: string };

export type LeadsAdded = { uploaded: number; alreadyEmailed: number; blocked: number; invalid: number };

/**
 * Adds people to the campaign, up to 1,000 per call. Anyone already in this
 * Instantly workspace is skipped, so nobody gets a second sequence.
 */
export async function addLeads(key: string, campaignId: string, leads: LeadInput[], batchKey: string): Promise<LeadsAdded> {
  const total: LeadsAdded = { uploaded: 0, alreadyEmailed: 0, blocked: 0, invalid: 0 };
  for (let start = 0; start < leads.length; start += 1000) {
    const data = await call<{ leads_uploaded?: number; skipped_count?: number; duplicated_leads?: number; in_blocklist?: number; invalid_email_count?: number }>(key, "POST", "leads/add", {
      campaign_id: campaignId,
      leads: leads.slice(start, start + 1000),
      skip_if_in_workspace: true,
      idempotency_key: `${batchKey}-${start}`.slice(0, 128),
    });
    total.uploaded += data.leads_uploaded ?? 0;
    total.alreadyEmailed += (data.skipped_count ?? 0) + (data.duplicated_leads ?? 0);
    total.blocked += data.in_blocklist ?? 0;
    total.invalid += data.invalid_email_count ?? 0;
  }
  return total;
}

export async function activateCampaign(key: string, campaignId: string): Promise<void> {
  await call(key, "POST", `campaigns/${encodeURIComponent(campaignId)}/activate`);
}

export async function pauseCampaign(key: string, campaignId: string): Promise<void> {
  await call(key, "POST", `campaigns/${encodeURIComponent(campaignId)}/pause`);
}

type AnalyticsRow = {
  campaign_id: string;
  campaign_status: number;
  leads_count?: number;
  contacted_count?: number;
  emails_sent_count?: number;
  reply_count_unique?: number;
  reply_count?: number;
  reply_count_automatic_unique?: number;
  bounced_count?: number;
  unsubscribed_count?: number;
};

const CAMPAIGN_PROBLEMS: Record<number, string> = {
  [-99]: "Instantly suspended the sending account",
  [-1]: "The mailboxes need attention in Instantly",
  [-2]: "Paused by Instantly: too many emails bounced",
};

/** Instantly's numbers per campaign, as the screen shows them. Pure. */
export function toStats(rows: AnalyticsRow[]): Map<string, CampaignStats & { status: number }> {
  return new Map(
    rows.map((row) => [
      row.campaign_id,
      {
        status: row.campaign_status,
        people: row.leads_count ?? 0,
        contacted: row.contacted_count ?? 0,
        sent: row.emails_sent_count ?? 0,
        // Out-of-office and other automatic replies aren't counted as replies.
        replies: Math.max(0, (row.reply_count_unique ?? row.reply_count ?? 0) - (row.reply_count_automatic_unique ?? 0)),
        bounced: row.bounced_count ?? 0,
        unsubscribed: row.unsubscribed_count ?? 0,
        problem: CAMPAIGN_PROBLEMS[row.campaign_status] ?? null,
      },
    ]),
  );
}

export async function campaignStats(key: string, campaignIds: string[]): Promise<Map<string, CampaignStats & { status: number }>> {
  if (campaignIds.length === 0) return new Map();
  const query = new URLSearchParams();
  for (const id of campaignIds.slice(0, 50)) query.append("ids", id);
  const rows = await call<AnalyticsRow[]>(key, "GET", "campaigns/analytics", undefined, query);
  return toStats(Array.isArray(rows) ? rows : []);
}

type StepRow = { step: string | null; variant: string | null; sent?: number; unique_replies?: number; unique_replies_automatic?: number };

/** The first email's versions (A, B…) with sends and replies. Pure. */
export function toVersions(rows: StepRow[]): VersionStats[] {
  const byVersion = new Map<string, VersionStats>();
  // The first email is the lowest step seen (Instantly's examples count steps from 1).
  const steps = rows.filter((row) => row.step !== null && row.variant !== null).map((row) => Number(row.step));
  const first = steps.length ? Math.min(...steps) : null;
  for (const row of rows) {
    if (row.variant === null || row.step === null || Number(row.step) !== first) continue;
    const version = String.fromCharCode(65 + Number(row.variant));
    const found = byVersion.get(version) ?? { version, sent: 0, replies: 0 };
    found.sent += row.sent ?? 0;
    found.replies += Math.max(0, (row.unique_replies ?? 0) - (row.unique_replies_automatic ?? 0));
    byVersion.set(version, found);
  }
  return [...byVersion.values()].sort((a, b) => a.version.localeCompare(b.version));
}

/** How each version of the first email is doing in one campaign. */
export async function versionStats(key: string, campaignId: string): Promise<VersionStats[]> {
  const rows = await call<StepRow[]>(key, "GET", "campaigns/analytics/steps", undefined, new URLSearchParams({ campaign_id: campaignId }));
  return toVersions(Array.isArray(rows) ? rows : []);
}

// --- Replies ------------------------------------------------------------------

export type ReceivedEmail = { id: string; from: string; subject: string; text: string; receivedAt: string; mailbox: string; automatic: boolean };

type EmailRow = {
  id: string;
  from_address_email?: string | null;
  lead?: string | null;
  subject: string;
  body?: { text?: string; html?: string } | null;
  content_preview?: string | null;
  timestamp_email: string;
  eaccount: string;
  is_auto_reply?: number | null;
};

/** Strips the quoted earlier emails from a reply, so only what they wrote is left. Pure. */
export function replyOnly(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const cut = lines.findIndex((line) => /^\s*>/.test(line) || /^On .{4,120}wrote:\s*$/i.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line.trim()) || /^From:\s/i.test(line.trim()));
  return (cut >= 0 ? lines.slice(0, cut) : lines).join("\n").trim().slice(0, 2000);
}

/** Replies people sent to this campaign, newest first (Instantly allows 20 of these calls a minute). */
export async function listReplies(key: string, campaignId: string): Promise<ReceivedEmail[]> {
  const query = new URLSearchParams({ campaign_id: campaignId, email_type: "received", limit: "50", sort_order: "desc" });
  const data = await call<{ items: EmailRow[] }>(key, "GET", "emails", undefined, query);
  return (data.items ?? []).map((row) => ({
    id: row.id,
    from: (row.from_address_email ?? row.lead ?? "").toLowerCase(),
    subject: row.subject ?? "",
    text: replyOnly(row.body?.text || row.content_preview || ""),
    receivedAt: row.timestamp_email,
    mailbox: row.eaccount,
    automatic: row.is_auto_reply === 1,
  }));
}

/** Answers a reply from the mailbox it came in to, in the same thread. */
export async function sendReply(key: string, reply: { id: string; mailbox: string; subject: string }, text: string): Promise<void> {
  const subject = /^re:/i.test(reply.subject.trim()) ? reply.subject.trim() : `Re: ${reply.subject.trim()}`;
  await call(key, "POST", "emails/reply", { reply_to_uuid: reply.id, eaccount: reply.mailbox, subject, body: { text: text.trim(), html: text.trim().split(/\n/).map((line) => line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")).join("<br/>") } });
}

/** What Instantly holds about one person in a campaign: their name, company and website. Null when not found. */
export async function findLead(key: string, campaignId: string, email: string): Promise<{ firstName: string; lastName: string; company: string; website: string } | null> {
  const data = await call<{ items?: { email?: string; first_name?: string | null; last_name?: string | null; company_name?: string | null; website?: string | null }[] }>(key, "POST", "leads/list", {
    campaign: campaignId,
    search: email,
    limit: 5,
  });
  const row = (data.items ?? []).find((item) => item.email?.toLowerCase() === email.toLowerCase());
  return row ? { firstName: row.first_name ?? "", lastName: row.last_name ?? "", company: row.company_name ?? "", website: row.website ?? "" } : null;
}

/** Adds an email or a whole domain to Instantly's block list, so no campaign there emails it. */
export async function blockInInstantly(key: string, value: string): Promise<void> {
  await call(key, "POST", "block-lists-entries", { bl_value: value });
}
