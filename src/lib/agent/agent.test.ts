import assert from "node:assert/strict";
import test from "node:test";
import type { Decision } from "../ads/decisions.ts";
import { campaignMeetings, emailHash, type Booking } from "../outreach/calcom.ts";
import { hasVersionB, sequenceSteps, startChecks, type StartInput } from "../outreach/checks.ts";
import { campaignBody, toVersions } from "../outreach/instantly.ts";
import { holdReason } from "../sales/hubspot.ts";
import { adTask, answerRule, CAPS, defaultRules, digestEmail, emptySummary, followUpDate, healthProblem, parseRules, raiseAllowed, recentlyDismissed, RULES, RULE_IDS, startOfDay, taskKeys, worthTelling } from "./rules.ts";

const NOW = new Date("2026-12-14T10:00:00Z");

test("agent: every rule that sends or changes something starts as 'ask me', except pausing a campaign that hurts the mailboxes", () => {
  const rules = defaultRules();
  // Adding people to your own HubSpot and posting the note to your own chat start on: neither reaches anyone outside.
  const startOn = new Set(["pause_unhealthy", "hubspot_add", "post_to_chat"]);
  for (const id of RULE_IDS) assert.equal(rules[id], startOn.has(id) ? "auto" : "ask", id);
  assert.deepEqual(RULES.hubspot_add.modes, ["off", "auto"]);
  assert.deepEqual(RULES.post_to_chat.modes, ["off", "auto"]);
  assert.ok(!RULES.ads_resume.modes.includes("auto"), "turning ads back on always asks");
  assert.ok(!RULES.ads_revise.modes.includes("auto"));
});

test("agent: saved rules keep only allowed modes; anything else falls back to the default", () => {
  const rules = parseRules({ answer_interested: "auto", ads_resume: "auto", ads_scale: "nonsense", made_up: "auto" });
  assert.equal(rules.answer_interested, "auto");
  assert.equal(rules.ads_resume, "ask", "auto isn't allowed for resuming ads");
  assert.equal(rules.ads_scale, "ask");
  assert.equal(parseRules(null).follow_up_later, "ask");
});

test("agent: only replies worth answering have an answer rule", () => {
  assert.equal(answerRule("interested"), "answer_interested");
  assert.equal(answerRule("question"), "answer_question");
  assert.equal(answerRule("later"), "answer_later");
  assert.equal(answerRule("wrong_person"), "answer_wrong_person");
  for (const kind of ["stop", "not_interested", "out_of_office", "other"] as const) assert.equal(answerRule(kind), null, kind);
});

test("agent: a campaign is judged only after 30 emails; bounces over 3% or stops over 2% pause it", () => {
  assert.equal(healthProblem({ contacted: 29, bounced: 10, unsubscribed: 10 }), null);
  assert.match(healthProblem({ contacted: 100, bounced: 4, unsubscribed: 0 }) ?? "", /4% of emails bounced/);
  assert.match(healthProblem({ contacted: 100, bounced: 3, unsubscribed: 3 }) ?? "", /3% asked to stop/);
  assert.equal(healthProblem({ contacted: 100, bounced: 3, unsubscribed: 2 }), null, "exactly at the line is fine");
});

test("agent: 'not now' follow-ups go on the date they named, or 30 days later", () => {
  assert.equal(followUpDate("2027-03-01", "2026-12-10T08:00:00Z", NOW), "2027-03-01T09:00:00.000Z");
  assert.equal(followUpDate(null, "2026-12-10T08:00:00Z", NOW), new Date(Date.parse("2026-12-10T08:00:00Z") + 30 * 86_400_000).toISOString());
  assert.equal(followUpDate("2026-01-01", "2026-12-10T08:00:00Z", NOW), followUpDate(null, "2026-12-10T08:00:00Z", NOW), "a date in the past is ignored");
  assert.equal(followUpDate("2029-01-01", "2026-12-10T08:00:00Z", NOW), followUpDate(null, "2026-12-10T08:00:00Z", NOW), "more than a year away is ignored");
  assert.equal(followUpDate("March", "2026-12-10T08:00:00Z", NOW), followUpDate(null, "2026-12-10T08:00:00Z", NOW));
  const old = followUpDate(null, "2026-01-01T08:00:00Z", NOW);
  assert.ok(Date.parse(old) > NOW.getTime(), "an old reply's follow-up is never in the past");
});

const decision = (fields: Partial<Decision>): Decision => ({ campaignId: "c1", campaignName: "Brand search", verdict: "keep", headline: "Headline.", reasons: ["Reason one."], metrics: { spend: 100, results: 3, costPerResult: 33, clickRate: 0.02, shareOfSpend: 0.2, frequency: 1.5 }, ...fields });

test("agent: campaign decisions become ad tasks under the right rule", () => {
  assert.equal(adTask(decision({ verdict: "keep" }), "Google"), null);
  const pause = adTask(decision({ verdict: "pause", action: { type: "pause" } }), "Facebook");
  assert.equal(pause?.rule, "ads_pause");
  assert.match(pause?.title ?? "", /Pause “Brand search” on Facebook/);
  const scale = adTask(decision({ verdict: "scale", action: { type: "budget", from: 50, to: 60 } }), "Google");
  assert.deepEqual(scale?.change, { type: "budget", from: 50, to: 60 });
  assert.equal(adTask(decision({ verdict: "off", action: { type: "resume" } }), "X")?.rule, "ads_resume");
  assert.equal(adTask(decision({ verdict: "revise", action: { type: "revise", problem: "tired" } }), "TikTok")?.rule, "ads_revise");
});

test("agent: budget raises on its own are at most 20% and not more often than every 3 days", () => {
  assert.deepEqual(raiseAllowed({ from: 50, to: 60 }, null, NOW), { ok: true });
  assert.equal(raiseAllowed({ from: 50, to: 70 }, null, NOW).ok, false);
  assert.equal(raiseAllowed({ from: 50, to: 40 }, null, NOW).ok, false, "cuts are never automatic");
  assert.equal(raiseAllowed({ from: 50, to: 60 }, new Date(NOW.getTime() - 2 * 86_400_000).toISOString(), NOW).ok, false);
  assert.equal(raiseAllowed({ from: 50, to: 60 }, new Date(NOW.getTime() - 4 * 86_400_000).toISOString(), NOW).ok, true);
});

test("agent: a dismissed task stays quiet for a week; keys are stable", () => {
  assert.equal(recentlyDismissed(new Date(NOW.getTime() - 6 * 86_400_000).toISOString(), NOW), true);
  assert.equal(recentlyDismissed(new Date(NOW.getTime() - 8 * 86_400_000).toISOString(), NOW), false);
  assert.equal(recentlyDismissed(null, NOW), false);
  assert.equal(taskKeys.ads("meta", "123", "ads_pause"), "ads:ads_pause:meta:123");
  assert.equal(taskKeys.answer("c", "r"), "outreach:answer:c:r");
  assert.equal(startOfDay(NOW), "2026-12-14T00:00:00.000Z");
  assert.equal(CAPS.autoAnswersPerDay, 20);
});

test("agent: the digest goes out for new work, and for a problem only the first time", () => {
  const quiet = emptySummary("schedule", NOW);
  assert.equal(worthTelling(quiet), false);
  const failing = { ...quiet, problems: ["Instantly: key stopped working"] };
  assert.equal(worthTelling(failing, null), true);
  assert.equal(worthTelling(failing, failing), false, "the same problem isn't emailed twice");
  const busy = { ...quiet, asked: ["Has a question: maria@harbour.example <script>"], done: ["Paused “Test”"] };
  const email = digestEmail("CheckTag", busy, "https://merismos.io/");
  assert.equal(email.subject, "CheckTag: 1 waiting for you, 1 done");
  assert.match(email.text, /https:\/\/merismos\.io\/agent/);
  assert.ok(!email.html.includes("<script>"), "names and text are escaped");
});

test("outreach: version B goes in the first step as a second variant, and turns on reply-rate picking", () => {
  const emails = [
    { subject: "invoices", body: "Hi {{firstName}}", waitDays: 0, versionB: { subject: "paid on time", body: "Hello {{firstName}}" } },
    { subject: "", body: "Second", waitDays: 3 },
  ];
  const steps = sequenceSteps(emails, "Sam");
  assert.equal(steps[0].variants.length, 2);
  assert.equal(steps[0].variants[1].subject, "paid on time");
  assert.equal(steps[1].variants.length, 1);
  const body = campaignBody({ name: "Test", emails, signOff: "Sam", senders: ["a@b.co"], dailyLimit: 20, timezone: "Etc/GMT" });
  assert.deepEqual((body as { auto_variant_select?: unknown }).auto_variant_select, { trigger: "reply_rate" });
  const plain = campaignBody({ name: "Test", emails: [{ subject: "x", body: "y", waitDays: 0 }], signOff: "Sam", senders: ["a@b.co"], dailyLimit: 20, timezone: "Etc/GMT" });
  assert.equal((plain as { auto_variant_select?: unknown }).auto_variant_select, undefined);
  assert.equal(hasVersionB({ subject: "a", body: "b", waitDays: 0, versionB: { subject: "", body: "x" } }), false);
});

test("outreach: a half-written version B or a bad placeholder in it blocks the start", () => {
  const base: StartInput = { instantlyConnected: true, mailboxes: [{ email: "a@b.co", ready: true, warmupScore: 95, problem: null }], senders: ["a@b.co"], people: 5, emails: [{ subject: "hi", body: "Hi", waitDays: 0 }], settings: { senderName: "Sam", postalAddress: "1 Road" }, unapproved: [], confirmed: true };
  const emailsCheck = (input: StartInput) => startChecks(input).find((check) => check.key === "emails")!;
  assert.equal(emailsCheck(base).ok, true);
  assert.equal(emailsCheck({ ...base, emails: [{ subject: "hi", body: "Hi", waitDays: 0, versionB: { subject: "", body: "only a body" } }] }).ok, false);
  assert.equal(emailsCheck({ ...base, emails: [{ subject: "hi", body: "Hi", waitDays: 0, versionB: { subject: "b", body: "{{city}}" } }] }).ok, false);
});

test("outreach: version numbers come from the first step only, as A, B…", () => {
  const versions = toVersions([
    { step: "1", variant: "0", sent: 50, unique_replies: 3, unique_replies_automatic: 1 },
    { step: "1", variant: "1", sent: 48, unique_replies: 5, unique_replies_automatic: 0 },
    { step: "2", variant: "0", sent: 40, unique_replies: 9 },
    { step: null, variant: null, sent: 4 },
  ]);
  assert.deepEqual(versions, [{ version: "A", sent: 50, replies: 2 }, { version: "B", sent: 48, replies: 5 }]);
  assert.deepEqual(toVersions([]), []);
});

test("outreach: meetings count people the campaign emailed, after it started, and not cancelled ones", () => {
  const hashes = new Set([emailHash("Ada@Brightside.co")]);
  const booking = (fields: Partial<Booking>): Booking => ({ id: "b1", title: "20 min", start: "2026-12-20T10:00:00Z", status: "accepted", createdAt: "2026-12-12T10:00:00Z", emails: ["ada@brightside.co"], ...fields });
  const meetings = campaignMeetings([booking({}), booking({ id: "b2", status: "cancelled" }), booking({ id: "b3", createdAt: "2026-11-01T00:00:00Z" }), booking({ id: "b4", emails: ["someone@else.co"] })], hashes, "2026-12-01T00:00:00Z");
  assert.deepEqual(meetings.map((meeting) => meeting.id), ["b1"]);
  assert.equal(meetings[0].email, "ada@brightside.co");
  assert.equal(emailHash(" ADA@brightside.co "), emailHash("ada@brightside.co"));
});

test("sales: HubSpot holds back customers, open deals and anyone unsubscribed", () => {
  assert.equal(holdReason({ hs_email_optout: "true" }), "unsubscribed in HubSpot");
  assert.equal(holdReason({ lifecyclestage: "customer" }), "a customer in HubSpot");
  assert.equal(holdReason({ lifecyclestage: "opportunity" }), "in an open deal in HubSpot");
  assert.equal(holdReason({ lifecyclestage: "lead", num_associated_deals: "2" }), "has a deal in HubSpot");
  assert.equal(holdReason({ lifecyclestage: "lead", hs_email_optout: "false", num_associated_deals: "0" }), null);
  assert.equal(holdReason({}), null);
});
