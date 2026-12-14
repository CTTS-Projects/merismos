"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, removeConnection, saveConnection } from "@/lib/data/connections";
import { deleteDraft, getCampaign, getSettings, loadOutreach, OutreachStoreError, saveDraft, saveSettings, updateCampaign } from "@/lib/data/outreach";
import { getViewer } from "@/lib/data/viewer";
import { ApolloError, checkApolloKey, lookUpEmails, MAX_LOOKUP, searchPeople } from "@/lib/outreach/apollo";
import { canStart, cleanPeople, footer, MAX_EMAILS, MAX_PEOPLE, parseDoNotEmail, PER_MAILBOX, startChecks, TIMEZONES } from "@/lib/outreach/checks";
import { taskKeys } from "@/lib/agent/rules";
import { closeTask } from "@/lib/data/agent";
import { CalcomError, checkCalcomKey, emailHash } from "@/lib/outreach/calcom";
import { forgetStats, noteExpired, outreachConnections, storedKey } from "@/lib/outreach/connection";
import { HubSpotError, hubspotHolds } from "@/lib/sales/hubspot";
import { hubspotTokenFor } from "@/lib/sales/hubspot-auth";
import { activateCampaign, addLeads, blockInInstantly, createCampaign, InstantlyError, listMailboxes, pauseCampaign, sendReply } from "@/lib/outreach/instantly";
import type { FoundPerson, OutreachDraft, Prospect } from "@/lib/outreach/types";
import { twinContext } from "@/lib/research/route-context";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Everything on the Outreach screen that changes something. Sending only
 * happens in startOutreach, after the person said yes on screen, and every
 * change is written to the audit log.
 */

export type OutreachResult<T = null> = { ok: true; message: string; data: T } | { ok: false; error: string };

const ok = <T,>(message: string, data: T): OutreachResult<T> => ({ ok: true, message, data });

async function liveContext() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspace: viewer.workspace, workspaceId: viewer.workspace.id };
}

type Context = NonNullable<Awaited<ReturnType<typeof liveContext>>>;

function describe(error: unknown): string {
  if (error instanceof InstantlyError || error instanceof ApolloError || error instanceof CalcomError || error instanceof ConnectionError || error instanceof CryptoKeyError || error instanceof OutreachStoreError) return error.message;
  console.error("[actions/outreach]", error);
  return "That didn't work. Try again.";
}

/** Runs one action for a signed-in workspace, turning failures into a message. */
async function withContext<T>(work: (context: Context) => Promise<OutreachResult<T>>): Promise<OutreachResult<T>> {
  const context = await liveContext();
  if (!context) return { ok: false, error: "Sign in to use outreach." };
  try {
    return await work(context);
  } catch (error) {
    await noteExpired(context.supabase, context.workspaceId, error).catch(() => {});
    return { ok: false, error: describe(error) };
  }
}

// --- Connecting ---------------------------------------------------------------

const keySchema = z.string().trim().min(10).max(400).regex(/^[\w\-.:=+/]+$/);

/** Saves this workspace's own Instantly key, after checking it can see the mailboxes. */
export async function connectInstantly(key: string): Promise<OutreachResult> {
  const parsed = keySchema.safeParse(key);
  if (!parsed.success) return { ok: false, error: "That doesn't look like an Instantly API key. Copy it again from Instantly." };
  return withContext(async ({ supabase, workspaceId }) => {
    const mailboxes = await listMailboxes(parsed.data);
    await saveConnection(supabase, workspaceId, "instantly", {
      token: parsed.data,
      expiresAt: null,
      accounts: mailboxes.map((mailbox) => ({ id: mailbox.email, name: mailbox.email, currency: "", active: mailbox.ready })),
    });
    await audit(supabase, workspaceId, "outreach.instantly.connected", { mailboxes: mailboxes.length });
    revalidatePath("/outreach");
    const ready = mailboxes.filter((mailbox) => mailbox.ready).length;
    return ok(mailboxes.length ? `Instantly is connected. ${ready} of ${mailboxes.length} mailboxes can send.` : "Instantly is connected, but it has no mailboxes yet. Add one in Instantly first.", null);
  });
}

export async function connectApollo(key: string): Promise<OutreachResult> {
  const parsed = keySchema.safeParse(key);
  if (!parsed.success) return { ok: false, error: "That doesn't look like an Apollo API key. Copy it again from Apollo." };
  return withContext(async ({ supabase, workspaceId }) => {
    await checkApolloKey(parsed.data);
    await saveConnection(supabase, workspaceId, "apollo", { token: parsed.data, expiresAt: null, accounts: [] });
    await audit(supabase, workspaceId, "outreach.apollo.connected", {});
    revalidatePath("/outreach");
    return ok("Apollo is connected. Find people below.", null);
  });
}

/** Saves this workspace's own Cal.com key, after checking it can read bookings. Read-only use. */
export async function connectCalcom(key: string): Promise<OutreachResult> {
  const parsed = keySchema.safeParse(key);
  if (!parsed.success || !parsed.data.startsWith("cal_")) return { ok: false, error: "That doesn't look like a Cal.com API key. They start with cal_. Copy it again from Cal.com." };
  return withContext(async ({ supabase, workspaceId }) => {
    await checkCalcomKey(parsed.data);
    await saveConnection(supabase, workspaceId, "calcom", { token: parsed.data, expiresAt: null, accounts: [] });
    await audit(supabase, workspaceId, "outreach.calcom.connected", {});
    revalidatePath("/outreach");
    return ok("Cal.com is connected. Meetings booked by people you emailed will show on each campaign.", null);
  });
}

const TOOL_NAMES = { instantly: "Instantly", apollo: "Apollo", calcom: "Cal.com" } as const;

export async function disconnectOutreachTool(tool: "instantly" | "apollo" | "calcom"): Promise<OutreachResult> {
  const platform = z.enum(["instantly", "apollo", "calcom"]).parse(tool);
  return withContext(async ({ supabase, workspaceId }) => {
    await removeConnection(supabase, workspaceId, platform);
    await audit(supabase, workspaceId, `outreach.${platform}.disconnected`, {});
    revalidatePath("/outreach");
    return ok(`${TOOL_NAMES[platform]} is disconnected. Nothing in it was changed.`, null);
  });
}

// --- Finding people -----------------------------------------------------------

const filtersSchema = z.object({
  titles: z.array(z.string().trim().min(1).max(80)).max(10),
  seniorities: z.array(z.string().max(20)).max(11),
  locations: z.array(z.string().trim().min(1).max(80)).max(10),
  sizes: z.array(z.string().regex(/^\d+,\d+$/)).max(8),
  keywords: z.string().max(120),
});

export async function findPeople(filters: z.input<typeof filtersSchema>, page: number): Promise<OutreachResult<{ people: FoundPerson[]; total: number }>> {
  const parsed = filtersSchema.safeParse(filters);
  if (!parsed.success) return { ok: false, error: "Check the filters: up to 10 job titles and 10 places." };
  const { titles, seniorities, locations, sizes, keywords } = parsed.data;
  if (!titles.length && !seniorities.length && !keywords.trim()) return { ok: false, error: "Add a job title, a seniority or a keyword, so the search is about your buyers." };
  return withContext(async ({ supabase, workspaceId }) => {
    const key = await storedKey(supabase, workspaceId, "apollo");
    if (!key) return { ok: false, error: "Connect Apollo first, or paste your own list." };
    const found = await searchPeople(key, parsed.data, Math.max(1, Math.min(500, Math.round(page) || 1)));
    return ok(found.total ? `${found.total.toLocaleString("en")} people match.` : "Nobody matches. Try fewer filters.", found);
  });
}

/** Looks up work emails for the people ticked. Uses the workspace's Apollo credits. */
export async function getEmails(ids: string[]): Promise<OutreachResult<{ people: Prospect[]; asked: number; credits: number }>> {
  const parsed = z.array(z.string().regex(/^[a-f0-9]{10,40}$/i)).min(1).max(MAX_LOOKUP).safeParse(ids);
  if (!parsed.success) return { ok: false, error: `Pick between 1 and ${MAX_LOOKUP} people.` };
  return withContext(async ({ supabase, workspaceId }) => {
    const key = await storedKey(supabase, workspaceId, "apollo");
    if (!key) return { ok: false, error: "Connect Apollo first." };
    const found = await lookUpEmails(key, parsed.data);
    await audit(supabase, workspaceId, "outreach.apollo.emails_found", { asked: found.asked, found: found.people.length, credits: found.credits });
    const missing = found.asked - found.people.length;
    return ok(`Found ${found.people.length} verified email${found.people.length === 1 ? "" : "s"}${missing ? `; ${missing} had none Apollo could verify` : ""}.`, found);
  });
}

// --- The campaign being prepared ----------------------------------------------

const prospectSchema = z.object({
  email: z.string().email().max(320),
  firstName: z.string().max(120),
  lastName: z.string().max(120),
  company: z.string().max(200),
  website: z.string().max(200),
  title: z.string().max(200),
  source: z.enum(["apollo", "list"]),
});
const emailSchema = z.object({
  subject: z.string().max(200),
  body: z.string().max(5000),
  waitDays: z.number().int().min(0).max(14),
  versionB: z.object({ subject: z.string().max(200), body: z.string().max(5000) }).nullable().optional(),
});
const draftSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().trim().max(200),
  people: z.array(prospectSchema).max(MAX_PEOPLE),
  emails: z.array(emailSchema).max(MAX_EMAILS),
  facts: z.object({ claimsUsed: z.array(z.string().max(500)).max(30), unapproved: z.array(z.string().max(500)).max(30) }),
});

export async function saveOutreachDraft(draft: OutreachDraft): Promise<OutreachResult<{ id: string }>> {
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success) return { ok: false, error: `Up to ${MAX_PEOPLE} people and ${MAX_EMAILS} emails per campaign.` };
  return withContext(async ({ supabase, workspaceId }) => {
    const id = await saveDraft(supabase, workspaceId, { ...parsed.data, name: parsed.data.name || "New campaign" });
    return ok("Saved", { id });
  });
}

export async function clearOutreachDraft(id: string): Promise<OutreachResult> {
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: "Nothing to clear." };
  return withContext(async ({ supabase, workspaceId }) => {
    await deleteDraft(supabase, workspaceId, parsed.data);
    revalidatePath("/outreach");
    return ok("Cleared. Start a new campaign below.", null);
  });
}

// --- Settings -----------------------------------------------------------------

const settingsSchema = z.object({
  senderName: z.string().trim().max(120),
  postalAddress: z.string().trim().max(300),
  bookingLink: z.union([z.literal(""), z.string().trim().url().max(300).refine((value) => value.startsWith("https://"), "Use an https:// link")]),
});

export async function saveOutreachSettings(values: z.input<typeof settingsSchema>): Promise<OutreachResult> {
  const parsed = settingsSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: "Check the booking link: it should start with https://." };
  return withContext(async ({ supabase, workspaceId }) => {
    await saveSettings(supabase, workspaceId, parsed.data);
    return ok("Saved", null);
  });
}

/** Saves the do-not-email list and adds anything new to Instantly's block list too. */
export async function saveDoNotEmail(text: string): Promise<OutreachResult<{ entries: string[] }>> {
  if (typeof text !== "string" || text.length > 200_000) return { ok: false, error: "That list is too long." };
  const { entries, invalid } = parseDoNotEmail(text);
  if (entries.length > 5000) return { ok: false, error: "Up to 5,000 emails and domains." };
  return withContext(async ({ supabase, workspaceId }) => {
    const { settings } = await getSettings(supabase, workspaceId);
    const added = entries.filter((entry) => !settings.doNotEmail.includes(entry));
    await saveSettings(supabase, workspaceId, { doNotEmail: entries });
    const key = await storedKey(supabase, workspaceId, "instantly");
    let pushed = 0;
    if (key) {
      for (const entry of added.slice(0, 200)) {
        // Already blocked in Instantly is fine.
        await blockInInstantly(key, entry).then(() => (pushed += 1), () => {});
      }
    }
    await audit(supabase, workspaceId, "outreach.do_not_email_saved", { total: entries.length, added: added.length, blockedInInstantly: pushed });
    revalidatePath("/outreach");
    const skipped = invalid.length ? ` Skipped ${invalid.length} that weren't an email or a domain: ${invalid.slice(0, 3).join(", ")}${invalid.length > 3 ? "…" : ""}.` : "";
    return ok(`Saved ${entries.length} on the do-not-email list${pushed ? `, and blocked ${pushed} new in Instantly` : ""}.${skipped}`, { entries });
  });
}

// --- Starting and stopping ----------------------------------------------------

const timezones = TIMEZONES.map((zone) => zone.value) as [string, ...string[]];
const startSchema = z.object({
  draft: draftSchema,
  senders: z.array(z.string().email()).min(1).max(50),
  perMailbox: z.number().int().refine((value) => (PER_MAILBOX as readonly number[]).includes(value)),
  timezone: z.enum(timezones),
  confirmed: z.literal(true),
});

/**
 * Starts sending, after the person said yes on screen. Re-checks every rule
 * here, creates the campaign in their Instantly, adds the people and starts
 * it. If adding people worked but starting didn't, trying again only starts it.
 */
export async function startOutreach(input: z.input<typeof startSchema>): Promise<OutreachResult<{ campaignId: string }>> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.some((issue) => issue.path[0] === "confirmed") ? "Tick the box to confirm you're allowed to email these people." : "Something on this campaign isn't valid. Check each part and try again." };
  const { draft, senders, perMailbox, timezone } = parsed.data;

  return withContext(async ({ supabase, workspace, workspaceId }) => {
    const [connections, { settings }, twin] = await Promise.all([outreachConnections(supabase, workspaceId), getSettings(supabase, workspaceId), twinContext(workspace)]);
    const key = connections.instantlyKey;
    const cleaned = cleanPeople(draft.people, { doNotEmail: settings.doNotEmail, ownDomain: workspace.domain ?? undefined });
    // People HubSpot knows as customers, in a deal, or unsubscribed don't get a cold email.
    let held = new Map<string, string>();
    const hubspotToken = await hubspotTokenFor(supabase, workspaceId).catch(() => null);
    if (hubspotToken && cleaned.people.length) {
      try {
        held = await hubspotHolds(hubspotToken, cleaned.people.map((person) => person.email));
      } catch (error) {
        if (!(error instanceof HubSpotError)) throw error;
        return { ok: false, error: `Couldn't check your list against HubSpot: ${error.message} Nothing was sent.` };
      }
    }
    const clean = { ...cleaned, people: cleaned.people.filter((person) => !held.has(person.email)) };
    const emails = draft.emails.filter((email) => email.body.trim());
    const checks = startChecks({ instantlyConnected: Boolean(key), mailboxes: connections.instantly.mailboxes, senders, people: clean.people.length, emails, settings, unapproved: draft.facts.unapproved, confirmed: true });
    if (!key || !canStart(checks)) {
      const failed = checks.find((check) => check.blocking && !check.ok);
      return { ok: false, error: failed?.detail ?? failed?.label ?? "Not ready to send yet." };
    }

    const id = await saveDraft(supabase, workspaceId, { ...draft, people: clean.people, emails, name: draft.name || "New campaign" });
    const saved = await getCampaign(supabase, workspaceId, id);
    const name = (draft.name || `Outreach ${new Date().toISOString().slice(0, 10)}`).slice(0, 200);
    const dailyLimit = perMailbox * senders.length;
    let instantlyId = saved?.instantlyId ?? null;
    let uploaded = saved?.instantlyId ? saved.peopleCount : 0;
    let skippedNote = "";

    if (!instantlyId) {
      instantlyId = await createCampaign(key, { name: `${name} (Merismos)`, emails, signOff: footer(settings, twin.company), senders, dailyLimit, timezone });
      const added = await addLeads(
        key,
        instantlyId,
        clean.people.map((person) => ({ email: person.email, first_name: person.firstName, last_name: person.lastName, company_name: person.company, website: person.website, job_title: person.title })),
        `merismos-${id}`,
      );
      uploaded = added.uploaded;
      await updateCampaign(supabase, workspaceId, id, { instantlyId, peopleCount: uploaded, senders, dailyLimit, timezone, name, leadHashes: clean.people.map((person) => emailHash(person.email)) });
      const skipped = added.alreadyEmailed + added.blocked + added.invalid;
      if (skipped) skippedNote = ` ${skipped} ${skipped === 1 ? "was" : "were"} left out: already emailed from your Instantly, on its block list, or not a valid address.`;
      if (held.size) skippedNote += ` ${held.size} ${held.size === 1 ? "was" : "were"} left out because HubSpot has them as a customer, in a deal, or unsubscribed.`;
      if (uploaded === 0) {
        await updateCampaign(supabase, workspaceId, id, { status: "failed", error: "Everyone on the list was already in your Instantly or blocked, so nothing was sent.", people: [] });
        revalidatePath("/outreach");
        return { ok: false, error: `Nobody new to email.${skippedNote} Nothing was sent.` };
      }
    }

    await activateCampaign(key, instantlyId);
    await updateCampaign(supabase, workspaceId, id, { status: "sending", people: [], startedAt: new Date().toISOString(), error: null });
    forgetStats(workspaceId);
    await audit(supabase, workspaceId, "outreach.campaign_started", { campaignId: id, instantlyCampaignId: instantlyId, people: uploaded, mailboxes: senders.length, dailyLimit, timezone, emails: emails.length });
    revalidatePath("/outreach");
    return ok(`Sending has started: ${uploaded} ${uploaded === 1 ? "person" : "people"}, up to ${dailyLimit} emails a day on weekdays.${skippedNote}`, { campaignId: id });
  });
}

/** Pauses or resumes one campaign. */
export async function setCampaignSending(campaignId: string, sending: boolean): Promise<OutreachResult> {
  const parsed = z.string().uuid().safeParse(campaignId);
  if (!parsed.success) return { ok: false, error: "That campaign isn't valid." };
  return withContext(async ({ supabase, workspaceId }) => {
    const campaign = await getCampaign(supabase, workspaceId, parsed.data);
    if (!campaign?.instantlyId || !["sending", "paused"].includes(campaign.status)) return { ok: false, error: "That campaign can't be changed from here." };
    const key = await storedKey(supabase, workspaceId, "instantly");
    if (!key) return { ok: false, error: "Connect Instantly again first." };
    if (sending) await activateCampaign(key, campaign.instantlyId);
    else await pauseCampaign(key, campaign.instantlyId);
    await updateCampaign(supabase, workspaceId, campaign.id, { status: sending ? "sending" : "paused" });
    forgetStats(workspaceId);
    await audit(supabase, workspaceId, sending ? "outreach.campaign_resumed" : "outreach.campaign_paused", { campaignId: campaign.id, name: campaign.name });
    revalidatePath("/outreach");
    return ok(sending ? `"${campaign.name}" is sending again.` : `"${campaign.name}" is paused. No more emails go out until you resume it.`, null);
  });
}

/** Pauses every campaign that's sending. */
export async function stopAllOutreach(): Promise<OutreachResult> {
  return withContext(async ({ supabase, workspaceId }) => {
    const key = await storedKey(supabase, workspaceId, "instantly");
    if (!key) return { ok: false, error: "Connect Instantly again first, or pause the campaigns in Instantly." };
    const { campaigns } = await loadOutreach(supabase, workspaceId);
    const sending = campaigns.filter((campaign) => campaign.status === "sending" && campaign.instantlyId);
    const failed: string[] = [];
    for (const campaign of sending) {
      try {
        await pauseCampaign(key, campaign.instantlyId!);
        await updateCampaign(supabase, workspaceId, campaign.id, { status: "paused" });
      } catch {
        failed.push(campaign.name);
      }
    }
    forgetStats(workspaceId);
    await audit(supabase, workspaceId, "outreach.all_paused", { paused: sending.length - failed.length, failed: failed.length });
    revalidatePath("/outreach");
    if (failed.length) return { ok: false, error: `Couldn't pause ${failed.join(", ")}. Pause ${failed.length === 1 ? "it" : "them"} in Instantly now.` };
    return ok(sending.length ? `All ${sending.length} campaign${sending.length === 1 ? " is" : "s are"} paused.` : "Nothing was sending.", null);
  });
}

/** Sends the answer the person wrote (or approved) to one reply. */
export async function answerReply(campaignId: string, replyId: string, text: string): Promise<OutreachResult> {
  const parsed = z.object({ campaignId: z.string().uuid(), replyId: z.string().min(1).max(100), text: z.string().trim().min(2).max(5000) }).safeParse({ campaignId, replyId, text });
  if (!parsed.success) return { ok: false, error: "Write the answer first." };
  return withContext(async ({ supabase, workspaceId }) => {
    const campaign = await getCampaign(supabase, workspaceId, parsed.data.campaignId);
    const reply = campaign?.repliesById[parsed.data.replyId];
    if (!campaign || !reply) return { ok: false, error: "That reply isn't in this campaign. Check replies again." };
    if (reply.answered) return { ok: false, error: "You've already answered this one." };
    const key = await storedKey(supabase, workspaceId, "instantly");
    if (!key) return { ok: false, error: "Connect Instantly again first." };
    await sendReply(key, reply, parsed.data.text);
    await updateCampaign(supabase, workspaceId, campaign.id, { replies: { ...campaign.repliesById, [reply.id]: { ...reply, answered: true } } });
    await closeTask(supabase, workspaceId, taskKeys.answer(campaign.id, reply.id), "done", "Answered on the Outreach page.").catch(() => {});
    await audit(supabase, workspaceId, "outreach.reply_sent", { campaignId: campaign.id, to: reply.from });
    return ok(`Sent to ${reply.from} from ${reply.mailbox}.`, null);
  });
}
