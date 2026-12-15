import type { SupabaseClient } from "@supabase/supabase-js";
import { isPlatformError, LIVE_PLATFORMS, moneyFormatter, PLATFORM_NAMES } from "@/lib/ads/check";
import { decideCampaigns } from "@/lib/ads/decisions";
import { applyAdChange, connectedDriver, lastBudgetChange, type AdFix } from "@/lib/ads/drivers";
import { resultWords } from "@/lib/dashboard";
import {
  claimRun,
  closeTasksFor,
  countAutoSince,
  createTask,
  finishRun,
  getAgentState,
  lastDecided,
  listTasks,
  openTask,
  releaseRun,
  updateTask,
  waitingCount,
} from "@/lib/data/agent";
import { audit, markExpired } from "@/lib/data/connections";
import { activeCampaigns, getSettings, updateCampaign, type StoredCampaign } from "@/lib/data/outreach";
import type { Workspace } from "@/lib/data/viewer";
import { completeRun, failRun, startRun } from "@/lib/data/research-store";
import { channelsForDelivery } from "@/lib/data/report-channels";
import { emailReady, sendEmail } from "@/lib/delivery/email";
import { deliverNotice } from "@/lib/delivery/send";
import { workspaceRecipients } from "@/lib/delivery/recipients";
import { integrationStatus } from "@/lib/env";
import { bookingsSince, campaignMeetings, emailHash } from "@/lib/outreach/calcom";
import { noteExpired, storedKey } from "@/lib/outreach/connection";
import { campaignStats, findLead, pauseCampaign, sendReply } from "@/lib/outreach/instantly";
import { markAnswered, syncReplies } from "@/lib/outreach/replies-sync";
import type { CampaignStats, OutreachSettings, SortedReply } from "@/lib/outreach/types";
import { REPLY_KINDS, writeFollowUp } from "@/lib/outreach/write";
import { twinContext } from "@/lib/research/route-context";
import { HubSpotError, upsertContacts, type NewContact } from "@/lib/sales/hubspot";
import { hubspotApp, hubspotWritesContacts } from "@/lib/sales/hubspot-app";
import { hubspotTokenFor } from "@/lib/sales/hubspot-auth";
import { siteUrl } from "@/lib/site";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  adTask,
  answerRule,
  CAPS,
  digestEmail,
  digestNotice,
  emptySummary,
  followUpDate,
  healthProblem,
  raiseAllowed,
  recentlyDismissed,
  startOfDay,
  taskKeys,
  worthTelling,
  type Area,
  type Rules,
  type RunSummary,
} from "./rules";

/**
 * The agent. Each run works through one workspace:
 *
 * - Outreach: reads new replies, answers or asks (per the rules), honours
 *   every request to stop, pauses a campaign that's hurting the mailboxes,
 *   counts meetings booked through Cal.com, and writes the follow-ups people
 *   asked for ("try me in March") when the day comes.
 * - Ads: turns each campaign decision into a task, and does pauses and
 *   budget raises on its own only when that rule allows it, within its caps.
 *
 * Runs every morning and afternoon (vercel.json), when someone presses Run
 * now, and for replies when someone opens Outreach or Agent. One run per
 * workspace at a time.
 */

type Ctx = {
  supabase: SupabaseClient;
  workspace: Workspace;
  now: Date;
  rules: Rules;
  summary: RunSummary;
  autoAnswers: number;
  /** People to add to HubSpot at the end of the run: interested replies and new meetings. */
  toHubspot: { email: string; instantlyId: string | null; why: string }[];
};

const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export type RunOutcome = { ran: true; summary: RunSummary; emailed: boolean } | { ran: false; why: "off" | "busy" | "setup" };

export async function runAgent(supabase: SupabaseClient, workspace: Workspace, options: { trigger: RunSummary["trigger"]; areas?: Area[]; tell?: boolean }): Promise<RunOutcome> {
  const state = await getAgentState(supabase, workspace.id);
  if (state.setupNeeded) return { ran: false, why: "setup" };
  if (!state.enabled) return { ran: false, why: "off" };
  if (!(await claimRun(supabase, workspace.id))) return { ran: false, why: "busy" };

  const now = new Date();
  const ctx: Ctx = { supabase, workspace, now, rules: state.rules, summary: emptySummary(options.trigger, now), autoAnswers: 0, toHubspot: [] };
  const areas = options.areas ?? ["outreach", "ads"];
  try {
    if (areas.includes("outreach")) await guard(ctx, "Outreach", () => runOutreach(ctx));
    if (areas.includes("ads")) await guard(ctx, "Ads", () => runAds(ctx));
    ctx.summary.waiting = await waitingCount(supabase, workspace.id);
  } finally {
    await finishRun(supabase, workspace.id, ctx.summary).catch(() => {});
  }

  let emailed = false;
  if (options.tell && worthTelling(ctx.summary, state.lastRun)) {
    if (emailReady()) {
      try {
        const { name, emails } = await workspaceRecipients(supabase, workspace.id);
        if (emails.length) emailed = (await sendEmail({ to: emails, ...digestEmail(name, ctx.summary, siteUrl()) })).sent;
      } catch (error) {
        console.error("[agent] digest", workspace.id, error);
      }
    }
    if (state.rules.post_to_chat === "auto") await postToChat(supabase, workspace, ctx.summary);
  }
  return { ran: true, summary: ctx.summary, emailed };
}

/** The same note to the Slack, Teams or Google Chat channels the weekly summary goes to. */
async function postToChat(supabase: SupabaseClient, workspace: Workspace, summary: RunSummary): Promise<void> {
  try {
    const channels = (await channelsForDelivery(supabase, workspace.id)).filter((channel) => channel.kind !== "email");
    if (!channels.length) return;
    const notice = digestNotice(workspace.name, summary, siteUrl());
    const results = await Promise.all(channels.map((channel) => deliverNotice(channel, notice)));
    for (const result of results) if (!result.sent) console.error("[agent] chat", workspace.id, result.kind, result.error);
  } catch (error) {
    console.error("[agent] chat", workspace.id, error);
  }
}

async function guard(ctx: Ctx, label: string, work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`[agent] ${label}`, ctx.workspace.id, error);
    await noteExpired(ctx.supabase, ctx.workspace.id, error).catch(() => {});
    ctx.summary.problems.push(`${label}: ${message(error)}`);
  }
}

// --- Outreach ------------------------------------------------------------------

type ReplyContext = { settings: OutreachSettings; company: string; approvedClaims: string[] };

async function runOutreach(ctx: Ctx): Promise<void> {
  const { supabase, workspace } = ctx;
  const key = await storedKey(supabase, workspace.id, "instantly");
  if (!key) return;
  const [campaigns, { settings }, twin] = await Promise.all([activeCampaigns(supabase, workspace.id), getSettings(supabase, workspace.id), twinContext(workspace, supabase)]);
  const replyContext: ReplyContext = { settings, company: twin.company, approvedClaims: twin.approvedClaims };
  ctx.autoAnswers = await countAutoSince(supabase, workspace.id, ["answer", "follow_up"], startOfDay(ctx.now));

  let stats = new Map<string, CampaignStats & { status: number }>();
  if (campaigns.length) {
    try {
      stats = await campaignStats(key, campaigns.map((campaign) => campaign.instantlyId!));
    } catch (error) {
      ctx.summary.problems.push(`Couldn't read campaign numbers from Instantly: ${message(error)}`);
    }
  }

  for (const campaign of campaigns) {
    try {
      const synced = await syncReplies(supabase, workspace.id, campaign, key, replyContext);
      for (const email of synced.stopped) await closeTasksFor(supabase, workspace.id, email, "dismissed", "They asked not to be emailed again.");
      if (synced.stopped.length) ctx.summary.done.push(`${synced.stopped.length} ${synced.stopped.length === 1 ? "person" : "people"} in “${campaign.name}” asked not to be emailed again. They're on your do-not-email list and Instantly's block list.`);
      await actOnReplies(ctx, campaign, synced.fresh, key);
    } catch (error) {
      await noteExpired(supabase, workspace.id, error).catch(() => {});
      ctx.summary.problems.push(`“${campaign.name}”: ${message(error)}`);
    }
    const found = campaign.instantlyId ? stats.get(campaign.instantlyId) : undefined;
    if (found) await guard(ctx, `“${campaign.name}”`, () => checkHealth(ctx, campaign, found, key));
  }

  await guard(ctx, "Meetings", () => countMeetings(ctx, campaigns));
  await guard(ctx, "Follow-ups", () => dueFollowUps(ctx, key, replyContext));
  await guard(ctx, "HubSpot", () => addToHubspot(ctx, key));
}

/**
 * Adds the people who replied interested or booked a meeting to HubSpot, with
 * the name and company Instantly holds for them. Only when the rule is on and
 * HubSpot is connected with permission to add contacts.
 */
async function addToHubspot(ctx: Ctx, key: string): Promise<void> {
  const { supabase, workspace } = ctx;
  if (ctx.rules.hubspot_add !== "auto" || ctx.toHubspot.length === 0) return;
  // With the HubSpot app, adding needs the optional permission, which is only asked for once it's switched on.
  if (hubspotApp() && !hubspotWritesContacts()) return;
  const token = await hubspotTokenFor(supabase, workspace.id).catch(() => null);
  if (!token) return;
  const unique = [...new Map(ctx.toHubspot.map((item) => [item.email.toLowerCase(), item])).values()].slice(0, 25);
  const people: NewContact[] = [];
  for (const item of unique) {
    const lead = item.instantlyId ? await findLead(key, item.instantlyId, item.email).catch(() => null) : null;
    people.push({ email: item.email, firstName: lead?.firstName, lastName: lead?.lastName, company: lead?.company, website: lead?.website });
  }
  try {
    await upsertContacts(token, people);
    await audit(supabase, workspace.id, "hubspot.contacts_added", { emails: people.map((person) => person.email), by: "agent" });
    ctx.summary.done.push(`Added to HubSpot: ${people.map((person) => person.email).join(", ")}.`);
  } catch (error) {
    if (error instanceof HubSpotError && error.expired) await markExpired(supabase, workspace.id, "hubspot").catch(() => {});
    ctx.summary.problems.push(`Couldn't add ${people.length === 1 ? people[0].email : `${people.length} people`} to HubSpot: ${message(error)}`);
  } finally {
    ctx.toHubspot = [];
  }
}

/**
 * New replies become tasks: an answer to send (or sent on its own, when that
 * rule allows it and today's cap isn't reached), and for "not now", a
 * follow-up on the day they named.
 */
async function actOnReplies(ctx: Ctx, campaign: StoredCampaign, fresh: SortedReply[], key: string): Promise<void> {
  const { supabase, workspace } = ctx;
  for (const reply of fresh) {
    if (reply.answered) continue;
    const label = REPLY_KINDS[reply.kind];
    const detail = { campaignId: campaign.id, campaignName: campaign.name, replyId: reply.id, from: reply.from, mailbox: reply.mailbox, subject: reply.subject, kind: reply.kind, said: reply.text, receivedAt: reply.receivedAt };
    const rule = answerRule(reply.kind);

    if (rule && reply.draft && ctx.rules[rule] !== "off") {
      const taskKey = taskKeys.answer(campaign.id, reply.id);
      const auto = ctx.rules[rule] === "auto" && ctx.autoAnswers < CAPS.autoAnswersPerDay;
      // The task is written first: its key is unique, so two runs can never send the same answer.
      const id = await createTask(supabase, workspace.id, { area: "outreach", kind: "answer", title: `${label}: ${reply.from}`, reason: reply.summary, detail: { ...detail, draft: reply.draft }, key: taskKey });
      if (id && auto) {
        try {
          await sendReply(key, reply, reply.draft);
          ctx.autoAnswers += 1;
          await markAnswered(supabase, workspace.id, campaign, reply.id);
          await updateTask(supabase, workspace.id, id, { status: "done", auto: true, result: "Sent on its own." });
          await audit(supabase, workspace.id, "outreach.reply_sent", { campaignId: campaign.id, to: reply.from, by: "agent" });
          ctx.summary.done.push(`Answered ${reply.from} (${label.toLowerCase()}) in “${campaign.name}”.`);
        } catch (error) {
          await updateTask(supabase, workspace.id, id, { result: `Couldn't send it on its own: ${message(error)}` });
          ctx.summary.asked.push(`${label}: ${reply.from} in “${campaign.name}”. Sending on its own failed, so it's waiting for you.`);
        }
      } else if (id) {
        ctx.summary.asked.push(`${label}: ${reply.from} in “${campaign.name}”. A draft answer is ready.`);
      }
    }

    if (reply.kind === "interested" && ctx.rules.hubspot_add === "auto") ctx.toHubspot.push({ email: reply.from, instantlyId: campaign.instantlyId, why: "interested" });

    if (reply.kind === "later" && ctx.rules.follow_up_later !== "off") {
      const dueAt = followUpDate(reply.followUpOn, reply.receivedAt, ctx.now);
      await createTask(supabase, workspace.id, {
        area: "outreach",
        kind: "follow_up",
        title: `Write to ${reply.from} again on ${day(dueAt)}`,
        reason: reply.followUpOn ? `They said to get back in touch then: ${reply.summary}` : `They said not now, with no date: ${reply.summary}`,
        detail: { ...detail, firstEmail: campaign.emails[0]?.body ?? "" },
        key: taskKeys.followUp(campaign.id, reply.id),
        dueAt,
      });
    }
  }
}

/** Pauses (or asks to pause) a campaign whose bounces or stop requests are hurting the mailboxes. */
async function checkHealth(ctx: Ctx, campaign: StoredCampaign, stats: CampaignStats & { status: number }, key: string): Promise<void> {
  const { supabase, workspace } = ctx;
  if (campaign.status !== "sending" || ![1, 4].includes(stats.status)) return;
  const problem = healthProblem(stats);
  if (!problem) return;
  const taskKey = taskKeys.pauseCampaign(campaign.id);
  if (await openTask(supabase, workspace.id, taskKey)) return;
  const last = await lastDecided(supabase, workspace.id, taskKey);
  if (last?.status === "dismissed" && recentlyDismissed(last.decidedAt, ctx.now)) return;

  const task = { area: "outreach" as const, kind: "pause_campaign", title: `Pause “${campaign.name}”`, reason: problem, detail: { campaignId: campaign.id, campaignName: campaign.name }, key: taskKey };
  if (ctx.rules.pause_unhealthy === "auto") {
    try {
      await pauseCampaign(key, campaign.instantlyId!);
      await updateCampaign(supabase, workspace.id, campaign.id, { status: "paused" });
      await createTask(supabase, workspace.id, { ...task, status: "done", auto: true, result: "Paused on its own." });
      await audit(supabase, workspace.id, "outreach.campaign_paused", { campaignId: campaign.id, name: campaign.name, by: "agent", why: problem });
      ctx.summary.done.push(`Paused “${campaign.name}”: ${problem}`);
      return;
    } catch (error) {
      task.reason = `${problem} Pausing on its own failed: ${message(error)}`;
    }
  }
  if (await createTask(supabase, workspace.id, task)) ctx.summary.asked.push(`Pause “${campaign.name}”: ${problem}`);
}

/** Meetings booked through the workspace's Cal.com by people its campaigns emailed. */
async function countMeetings(ctx: Ctx, campaigns: StoredCampaign[]): Promise<void> {
  const { supabase, workspace } = ctx;
  const calKey = await storedKey(supabase, workspace.id, "calcom");
  const started = campaigns.filter((campaign) => campaign.startedAt);
  if (!calKey || started.length === 0) return;
  const since = started.map((campaign) => campaign.startedAt!).sort()[0];
  const bookings = await bookingsSince(calKey, since);

  for (const campaign of started) {
    const hashes = new Set([...campaign.leadHashes, ...Object.values(campaign.repliesById).map((reply) => emailHash(reply.from))]);
    const found = campaignMeetings(bookings, hashes, campaign.startedAt);
    const known = new Map(campaign.meetings.map((meeting) => [meeting.id, meeting]));
    const fresh = found.filter((meeting) => !known.has(meeting.id));
    const merged = [...found, ...campaign.meetings.filter((meeting) => !found.some((item) => item.id === meeting.id))].slice(0, 200);
    if (JSON.stringify(merged) !== JSON.stringify(campaign.meetings)) await updateCampaign(supabase, workspace.id, campaign.id, { meetings: merged });
    for (const meeting of fresh) {
      await createTask(supabase, workspace.id, { area: "outreach", kind: "meeting", status: "done", auto: true, title: `${meeting.email} booked a meeting`, reason: `${meeting.title || "Meeting"} on ${day(meeting.start)}, from “${campaign.name}”.`, detail: { campaignId: campaign.id, email: meeting.email, start: meeting.start }, key: taskKeys.meeting(campaign.id, meeting.id), result: "Seen in Cal.com." });
      await closeTasksFor(supabase, workspace.id, meeting.email, "done", "They booked a meeting.");
      ctx.summary.done.push(`${meeting.email} booked a meeting for ${day(meeting.start)}, from “${campaign.name}”.`);
      if (ctx.rules.hubspot_add === "auto") ctx.toHubspot.push({ email: meeting.email, instantlyId: campaign.instantlyId, why: "meeting" });
    }
  }
}

type FollowUpDetail = { campaignId: string; campaignName: string; replyId: string; from: string; mailbox: string; subject: string; said: string; receivedAt: string; firstEmail?: string; draft?: string };

/** Follow-ups whose day has come: written now, then sent or put in front of you. */
async function dueFollowUps(ctx: Ctx, key: string, replyContext: ReplyContext): Promise<void> {
  const { supabase, workspace } = ctx;
  const due = await listTasks(supabase, workspace.id, { status: "waiting", kind: "follow_up", dueBy: ctx.now.toISOString(), limit: 10 });
  for (const task of due) {
    const detail = task.detail as FollowUpDetail;
    if (replyContext.settings.doNotEmail.includes(detail.from)) {
      await updateTask(supabase, workspace.id, task.id, { status: "dismissed", result: "They're on your do-not-email list." });
      continue;
    }
    let draft = detail.draft;
    let written = false;
    if (!draft) {
      if (!integrationStatus().ai) continue;
      const runId = await startRun(supabase, workspace.id, "agent", { task: task.id, kind: "follow_up" });
      try {
        const note = await writeFollowUp({ company: replyContext.company, senderName: replyContext.settings.senderName, approvedClaims: replyContext.approvedClaims, bookingLink: replyContext.settings.bookingLink }, { said: detail.said, receivedAt: detail.receivedAt, firstEmail: detail.firstEmail ?? "" });
        await completeRun(supabase, workspace.id, runId, "agent", { task: task.id }, note.usage);
        draft = note.body;
        written = true;
        await updateTask(supabase, workspace.id, task.id, { detail: { ...detail, draft } });
      } catch (error) {
        await failRun(supabase, workspace.id, runId, "agent", message(error)).catch(() => {});
        throw error;
      }
    }
    if (ctx.rules.follow_up_later === "auto" && ctx.autoAnswers < CAPS.autoAnswersPerDay) {
      try {
        await sendReply(key, { id: detail.replyId, mailbox: detail.mailbox, subject: detail.subject }, draft);
        ctx.autoAnswers += 1;
        await updateTask(supabase, workspace.id, task.id, { status: "done", auto: true, result: "Sent on its own." });
        await audit(supabase, workspace.id, "outreach.follow_up_sent", { campaignId: detail.campaignId, to: detail.from, by: "agent" });
        ctx.summary.done.push(`Wrote to ${detail.from} again, as they asked.`);
        continue;
      } catch (error) {
        await updateTask(supabase, workspace.id, task.id, { result: `Couldn't send it on its own: ${message(error)}` });
      }
    }
    if (written) ctx.summary.asked.push(`Write to ${detail.from} again: they asked you to get back in touch about now. A draft is ready.`);
  }
}

// --- Ads -------------------------------------------------------------------------

async function runAds(ctx: Ctx): Promise<void> {
  const { supabase, workspace } = ctx;
  for (const platform of LIVE_PLATFORMS) {
    const name = PLATFORM_NAMES[platform].short;
    let driver;
    try {
      driver = await connectedDriver(supabase, workspace.id, platform);
    } catch (error) {
      if (isPlatformError(error) && error.expired) await markExpired(supabase, workspace.id, platform).catch(() => {});
      ctx.summary.problems.push(`${name}: ${message(error)}`);
      continue;
    }
    if (!driver) continue;

    const decisions = decideCampaigns(driver.campaigns, moneyFormatter(driver.currency), resultWords(platform));
    const suggested = new Set<string>();
    for (const decision of decisions) {
      const task = adTask(decision, name);
      if (!task || ctx.rules[task.rule] === "off") continue;
      const taskKey = taskKeys.ads(platform, decision.campaignId, task.kind);
      suggested.add(taskKey);
      if (await openTask(supabase, workspace.id, taskKey)) continue;
      // Quiet for a week after you say no; new wording and turning back on also stay quiet a week after they're handled.
      const last = await lastDecided(supabase, workspace.id, taskKey);
      if (last && recentlyDismissed(last.decidedAt, ctx.now) && (last.status === "dismissed" || task.kind === "ads_revise" || task.kind === "ads_resume")) continue;
      // A budget changed in the last few days (by anyone) needs time to settle before another raise is even suggested.
      const lastRaise = task.change.type === "budget" ? await lastBudgetChange(supabase, workspace.id, platform, decision.campaignId) : null;
      if (lastRaise && ctx.now.getTime() - Date.parse(lastRaise) < CAPS.raiseCooldownDays * 86_400_000) continue;

      const detail = { platform, campaignId: decision.campaignId, campaignName: decision.campaignName, change: task.change, currency: driver.currency };
      let note = "";
      if (ctx.rules[task.rule] === "auto" && (task.change.type === "pause" || task.change.type === "budget")) {
        const doneToday = await countAutoSince(supabase, workspace.id, [task.kind], startOfDay(ctx.now));
        const cap = task.change.type === "pause" ? CAPS.adPausesPerDay : CAPS.adRaisesPerDay;
        let allowed: { ok: true } | { ok: false; why: string } = doneToday < cap ? { ok: true } : { ok: false, why: `it already did ${doneToday} today, its daily limit` };
        if (allowed.ok && task.change.type === "budget") allowed = raiseAllowed(task.change, lastRaise, ctx.now);
        if (allowed.ok) {
          const fix: AdFix = task.change.type === "budget" ? { platform, campaignId: decision.campaignId, action: "budget", dailyBudget: task.change.to } : { platform, campaignId: decision.campaignId, action: "pause" };
          try {
            const result = await applyAdChange(supabase, workspace.id, fix, "agent", driver);
            if (result.ok) {
              await createTask(supabase, workspace.id, { area: "ads", kind: task.kind, status: "done", auto: true, title: task.title, reason: task.reason, detail, key: taskKey, result: result.message });
              ctx.summary.done.push(`${result.message} (${name})`);
              continue;
            }
            note = result.error;
          } catch (error) {
            note = message(error);
          }
        } else {
          note = allowed.why;
        }
      }
      const reason = note ? `${task.reason} Not done on its own: ${note.replace(/\.$/, "")}.` : task.reason;
      if (await createTask(supabase, workspace.id, { area: "ads", kind: task.kind, title: task.title, reason, detail, key: taskKey })) ctx.summary.asked.push(task.title);
    }

    // Anything still waiting that the numbers no longer support is closed.
    const open = await listTasks(supabase, workspace.id, { status: "waiting", limit: 100 });
    for (const task of open) {
      if (task.area !== "ads" || task.detail.platform !== platform || suggested.has(task.key)) continue;
      await updateTask(supabase, workspace.id, task.id, { status: "dismissed", result: "The numbers changed, so this isn't needed now." });
    }
  }
}

// --- Running it --------------------------------------------------------------------

/**
 * New replies read with the Replies button go through the same rules as the
 * agent's own reads. Null when the agent is off (replies are still sorted).
 */
export async function actOnNewReplies(supabase: SupabaseClient, workspace: Workspace, campaign: StoredCampaign, fresh: SortedReply[], key: string): Promise<RunSummary | null> {
  const state = await getAgentState(supabase, workspace.id);
  if (state.setupNeeded || !state.enabled || fresh.length === 0) return null;
  const now = new Date();
  const ctx: Ctx = { supabase, workspace, now, rules: state.rules, summary: emptySummary("manual", now), autoAnswers: await countAutoSince(supabase, workspace.id, ["answer", "follow_up"], startOfDay(now)), toHubspot: [] };
  await actOnReplies(ctx, campaign, fresh, key);
  await guard(ctx, "HubSpot", () => addToHubspot(ctx, key));
  return ctx.summary;
}

/** Holds the workspace's turn while replies are read by hand, so the agent doesn't read them at the same time. */
export async function withTurn<T>(supabase: SupabaseClient, workspaceId: string, work: () => Promise<T>): Promise<T | "busy"> {
  const state = await getAgentState(supabase, workspaceId);
  if (state.setupNeeded) return work();
  if (!(await claimRun(supabase, workspaceId))) return "busy";
  try {
    return await work();
  } finally {
    await releaseRun(supabase, workspaceId).catch(() => {});
  }
}

/** Every workspace with ads or outreach connected, one after another, within the time the job has. */
export async function runAgentForAll(admin: SupabaseClient, options: { trigger: "schedule"; areas?: Area[]; deadline: number }): Promise<{ workspace: string; outcome: string; emailed?: boolean }[]> {
  const { data, error } = await admin.from("connections").select("workspace_id").in("platform", [...LIVE_PLATFORMS, "instantly"]).limit(5000);
  if (error) throw new Error(error.message);
  const ids = [...new Set((data ?? []).map((row) => row.workspace_id as string))];
  if (ids.length === 0) return [];
  const { data: rows, error: workspaceError } = await admin.from("workspaces").select("id, name, domain").in("id", ids);
  if (workspaceError) throw new Error(workspaceError.message);

  const results: { workspace: string; outcome: string; emailed?: boolean }[] = [];
  for (const workspace of (rows ?? []) as Workspace[]) {
    if (Date.now() > options.deadline) {
      results.push({ workspace: workspace.id, outcome: "skipped: out of time, next run picks it up" });
      continue;
    }
    try {
      const outcome = await runAgent(admin, workspace, { trigger: options.trigger, areas: options.areas, tell: true });
      results.push(outcome.ran ? { workspace: workspace.id, outcome: `done ${outcome.summary.done.length}, asked ${outcome.summary.asked.length}, problems ${outcome.summary.problems.length}`, emailed: outcome.emailed } : { workspace: workspace.id, outcome: outcome.why });
    } catch (failure) {
      console.error("[agent] run", workspace.id, failure);
      results.push({ workspace: workspace.id, outcome: `failed: ${message(failure).slice(0, 200)}` });
    }
  }
  return results;
}

/**
 * On a visit to Outreach or Agent: if replies haven't been read for a while,
 * read them now, after the page is sent. Uses the admin client because it
 * runs after the request is finished.
 */
export async function refreshRepliesIfStale(workspace: Workspace): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  try {
    const campaigns = await activeCampaigns(admin, workspace.id);
    const limit = CAPS.visitRefreshMinutes * 60_000;
    const stale = campaigns.some((campaign) => !campaign.repliesCheckedAt || Date.now() - Date.parse(campaign.repliesCheckedAt) > limit);
    if (stale) await runAgent(admin, workspace, { trigger: "visit", areas: ["outreach"] });
  } catch (error) {
    console.error("[agent] visit", workspace.id, error);
  }
}
