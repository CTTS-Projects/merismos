import assert from "node:assert/strict";
import test from "node:test";
import { searchQuery, toProspects } from "./apollo.ts";
import { campaignAdvice, canStart, cleanPeople, footer, OPT_OUT_LINE, parseDoNotEmail, parseList, sequenceSteps, startChecks, toHtml, unknownPlaceholders, type StartInput } from "./checks.ts";
import { campaignBody, replyOnly, toMailboxes, toStats } from "./instantly.ts";

test("outreach: a pasted CSV is read by its column names; lines without an email are skipped", () => {
  const { people, skipped } = parseList(["Email,First Name,Last Name,Company,Website", "ADA@Brightside.co, Ada, Okafor, \"Brightside, Studio\", https://www.brightside.co/about", "no email here,Tom", ""].join("\n"));
  assert.equal(skipped, 1);
  assert.deepEqual(people, [{ email: "ada@brightside.co", firstName: "Ada", lastName: "Okafor", company: "Brightside, Studio", website: "brightside.co", title: "", source: "list" }]);
  assert.deepEqual(parseList("Sam <sam@acme.io>\nlee@acme.io; Lee\nnothing").people.map((person) => person.email), ["sam@acme.io", "lee@acme.io"], "without a header, any address on a line is used");
  assert.deepEqual(parseList("name,email\nGrace Owen,grace@kite.co").people[0], { email: "grace@kite.co", firstName: "Grace", lastName: "Owen", company: "", website: "", title: "", source: "list" });
});

test("outreach: repeats, the do-not-email list and our own domain are left out", () => {
  const person = (email: string) => ({ email, firstName: "", lastName: "", company: "", website: "", title: "", source: "list" as const });
  const { entries, invalid } = parseDoNotEmail("boss@rival.com\n@competitor.io, https://www.blocked.org/x\nnot valid");
  assert.deepEqual(entries, ["boss@rival.com", "competitor.io", "blocked.org"]);
  assert.deepEqual(invalid, ["not valid"]);
  const result = cleanPeople([person("A@ok.com"), person("a@ok.com"), person("boss@rival.com"), person("x@sales.competitor.io"), person("me@example.com"), person("b@rival.com")], { doNotEmail: entries, ownDomain: "www.example.com" });
  assert.deepEqual(result.people.map((item) => item.email), ["a@ok.com", "b@rival.com"]);
  assert.equal(result.duplicates, 1);
  assert.equal(result.blocked, 3);
});

test("outreach: Instantly's delay is the wait before the next email, and text becomes safe HTML", () => {
  const steps = sequenceSteps(
    [
      { subject: "hello", body: "Hi {{firstName}},\n<b>Tom & co</b>", waitDays: 0 },
      { subject: "", body: "Second", waitDays: 3 },
      { subject: "", body: "Third", waitDays: 5 },
    ],
    "Sam\nExample Co, 1 Street",
  );
  assert.deepEqual(steps.map((step) => step.delay), [3, 5, 0]);
  assert.equal(steps[0].variants[0].body, "Hi {{firstName}},<br/>&lt;b&gt;Tom &amp; co&lt;/b&gt;<br/><br/>Sam<br/>Example Co, 1 Street");
  assert.equal(steps[1].variants[0].subject, "", "an empty follow-up subject replies in the same thread");
  assert.equal(toHtml('say "hi"'), "say &quot;hi&quot;");
  assert.deepEqual(unknownPlaceholders("Hi {{firstName}} at {{ companyName }} in {{city}}"), ["{{city}}"]);
  assert.equal(footer({ senderName: "Sam", postalAddress: "1 Street, London" }, "Example Co"), `Sam\nExample Co, 1 Street, London\n\n${OPT_OUT_LINE}`);
});

test("outreach: nothing starts without a mailbox, people, emails, an address and a yes", () => {
  const ready: StartInput = {
    instantlyConnected: true,
    mailboxes: [{ email: "sam@a.co", ready: true, warmupScore: 99, problem: null }, { email: "old@a.co", ready: false, warmupScore: 40, problem: "Warm-up is paused" }],
    senders: ["sam@a.co"],
    people: 12,
    emails: [{ subject: "hi", body: "Hi {{firstName}}", waitDays: 0 }],
    settings: { senderName: "Sam", postalAddress: "1 Street" },
    unapproved: [],
    confirmed: true,
  };
  assert.equal(canStart(startChecks(ready)), true);
  assert.equal(canStart(startChecks({ ...ready, confirmed: false })), false);
  assert.equal(canStart(startChecks({ ...ready, senders: ["sam@a.co", "old@a.co"] })), false, "a mailbox that can't send blocks");
  assert.equal(canStart(startChecks({ ...ready, settings: { senderName: "Sam", postalAddress: " " } })), false);
  assert.equal(canStart(startChecks({ ...ready, emails: [{ subject: "", body: "Hi", waitDays: 0 }] })), false, "the first email needs a subject");
  assert.equal(canStart(startChecks({ ...ready, emails: [{ subject: "hi", body: "Hi {{name}}", waitDays: 0 }] })), false);
  assert.equal(canStart(startChecks({ ...ready, people: 501 })), false);
  const warned = startChecks({ ...ready, unapproved: ["Saves 10 hours"], mailboxes: [{ ...ready.mailboxes[0], warmupScore: 70 }] });
  assert.equal(canStart(warned), true, "unapproved facts and a cool mailbox warn but don't block");
  assert.equal(warned.filter((check) => !check.ok).length, 2);
});

test("outreach: each campaign gets a plain next step from its numbers", () => {
  const base = { contacted: 200, replies: 4, bounced: 2, unsubscribed: 1, problem: null };
  assert.equal(campaignAdvice({ ...base, contacted: 20 }).tone, "wait");
  assert.match(campaignAdvice({ ...base, bounced: 10 }).text, /5% of emails bounced/);
  assert.equal(campaignAdvice({ ...base, unsubscribed: 6 }).tone, "act");
  assert.match(campaignAdvice({ ...base, replies: 1 }).text, /Under 1% replied/);
  assert.equal(campaignAdvice({ ...base, replies: 12 }).tone, "good");
  assert.equal(campaignAdvice({ ...base, problem: "Paused by Instantly: too many emails bounced" }).tone, "act");
});

test("outreach: Instantly mailboxes, numbers and replies come back in plain words", () => {
  assert.deepEqual(toMailboxes([
    { email: "Sam@A.co", status: 1, warmup_status: 1, stat_warmup_score: 97 },
    { email: "b@a.co", status: -2, warmup_status: 1 },
    { email: "c@a.co", status: 1, warmup_status: -2 },
  ]), [
    { email: "sam@a.co", ready: true, warmupScore: 97, problem: null },
    { email: "b@a.co", ready: false, warmupScore: null, problem: "Too many bounces" },
    { email: "c@a.co", ready: false, warmupScore: null, problem: "Emails are landing in spam" },
  ]);
  const stats = toStats([{ campaign_id: "c1", campaign_status: -2, leads_count: 50, contacted_count: 40, emails_sent_count: 70, reply_count_unique: 5, reply_count_automatic_unique: 2, bounced_count: 3, unsubscribed_count: 1 }]).get("c1")!;
  assert.equal(stats.replies, 3, "automatic replies don't count");
  assert.equal(stats.problem, "Paused by Instantly: too many emails bounced");
  assert.equal(replyOnly("Yes, send a time.\n\nOn Mon, 23 Nov 2026 at 10:00 Sam <sam@a.co> wrote:\n> Hi Jo"), "Yes, send a time.");
  const body = campaignBody({ name: "Test", emails: [{ subject: "hi", body: "Hi", waitDays: 0 }], signOff: "Sam", senders: ["sam@a.co"], dailyLimit: 20, timezone: "America/Detroit" });
  assert.equal(body.insert_unsubscribe_header, true);
  assert.equal(body.open_tracking, false);
  assert.equal(body.stop_on_reply, true);
  assert.deepEqual(body.campaign_schedule.schedules[0].days, { "0": false, "1": true, "2": true, "3": true, "4": true, "5": true, "6": false });
});

test("outreach: Apollo searches ask for verified emails, and only verified emails are kept", () => {
  const query = searchQuery({ titles: ["founder", "ceo"], seniorities: ["owner"], locations: ["London"], sizes: ["11,50"], keywords: " agency " }, 2);
  assert.deepEqual(query.getAll("person_titles[]"), ["founder", "ceo"]);
  assert.equal(query.get("q_keywords"), "agency");
  assert.equal(query.get("contact_email_status[]"), "verified");
  assert.equal(query.get("page"), "2");
  assert.deepEqual(toProspects([
    { email: "Ada@Bright.co", email_status: "verified", first_name: "Ada", last_name: "Okafor", title: "Founder", organization: { name: "Bright", primary_domain: "bright.co" } },
    { email: "guess@x.co", email_status: "unverified", first_name: "Tom" },
    null,
  ]), [{ email: "ada@bright.co", firstName: "Ada", lastName: "Okafor", company: "Bright", website: "bright.co", title: "Founder", source: "apollo" }]);
});
