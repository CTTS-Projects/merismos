import type { FoundPerson, Mailbox, OutreachCampaign, OutreachDraft, OutreachEmail, OutreachSettings, SortedReply, WrittenEmails } from "./types.ts";

/** Example outreach for the example workspace and for screens without keys. Clearly made up. */

export const SAMPLE_EMAILS: OutreachEmail[] = [
  {
    subject: "late invoices at {{companyName}}",
    body: "Hi {{firstName}},\n\nMost agency owners we speak to lose a few hours every week chasing invoices that are 30 days late.\n\nExample Co sends the reminders for you, in your own words, and stops the moment a client pays.\n\nWould it help to see how it would work for {{companyName}}? Here's a 20-minute slot if so: https://cal.example.com/sam/20min",
    waitDays: 0,
  },
  {
    subject: "",
    body: "Hi {{firstName}},\n\nOne question that might be useful even if now isn't the time: how many of your invoices last month were paid on time?\n\nIf it's under half, that's usually where the hours go. Happy to share what other agencies changed first.",
    waitDays: 3,
  },
  {
    subject: "",
    body: "Hi {{firstName}},\n\nI'll leave it here. If chasing invoices ever becomes a headache, just reply to this email and I'll pick it up.\n\nThanks for reading.",
    waitDays: 4,
  },
];

export function sampleEmails(): WrittenEmails {
  return { mode: "example", emails: SAMPLE_EMAILS, facts: { claimsUsed: ["Sends payment reminders automatically"], unapproved: [] } };
}

export const SAMPLE_SETTINGS: OutreachSettings = { senderName: "Sam Rivera", postalAddress: "1 Example Street, London EC1A 1AA", bookingLink: "https://cal.example.com/sam/20min", doNotEmail: ["competitor.example"] };

export const SAMPLE_MAILBOXES: Mailbox[] = [
  { email: "sam@getexample.co", ready: true, warmupScore: 98, problem: null },
  { email: "sam.rivera@tryexample.co", ready: true, warmupScore: 94, problem: null },
  { email: "hello@example-mail.co", ready: false, warmupScore: 71, problem: "Warm-up is paused" },
];

export const SAMPLE_FOUND: FoundPerson[] = [
  { id: "a1b2c3d4e5f60001", firstName: "Ada", lastName: "Ok***r", title: "Founder", company: "Brightside Studio", hasEmail: true },
  { id: "a1b2c3d4e5f60002", firstName: "Tom", lastName: "Ha***s", title: "Managing Director", company: "North & Field", hasEmail: true },
  { id: "a1b2c3d4e5f60003", firstName: "Priya", lastName: "Sh***a", title: "Head of Operations", company: "Loop Creative", hasEmail: true },
  { id: "a1b2c3d4e5f60004", firstName: "Luis", lastName: "Me***z", title: "Co-founder", company: "Tidewater Digital", hasEmail: true },
  { id: "a1b2c3d4e5f60005", firstName: "Grace", lastName: "Ow***n", title: "Finance Director", company: "Kite Agency", hasEmail: true },
];

export function sampleDraft(): OutreachDraft {
  return {
    id: null,
    name: "Agency owners, UK",
    people: [
      { email: "ada@brightside.example", firstName: "Ada", lastName: "Okafor", company: "Brightside Studio", website: "brightside.example", title: "Founder", source: "apollo" },
      { email: "tom@northfield.example", firstName: "Tom", lastName: "Hughes", company: "North & Field", website: "northfield.example", title: "Managing Director", source: "apollo" },
      { email: "priya@loop.example", firstName: "Priya", lastName: "Sharma", company: "Loop Creative", website: "loop.example", title: "Head of Operations", source: "list" },
    ],
    emails: SAMPLE_EMAILS,
    facts: { claimsUsed: ["Sends payment reminders automatically"], unapproved: [] },
  };
}

const SAMPLE_REPLIES: SortedReply[] = [
  {
    id: "sample-reply-1",
    from: "maria@harbour.example",
    subject: "late invoices at Harbour",
    text: "Hi Sam, this is timely. We have about 15 invoices overdue right now. Does it work with Xero?",
    receivedAt: "2026-11-23T10:12:00Z",
    mailbox: "sam@getexample.co",
    kind: "question",
    summary: "Has 15 overdue invoices; asks if it works with Xero",
    draft: "Hi Maria,\n\nThanks for the quick reply. I'd rather check your Xero setup with you than guess, so here's a 20-minute slot: https://cal.example.com/sam/20min\n\nSam",
    answered: false,
  },
  {
    id: "sample-reply-2",
    from: "jon@quarry.example",
    subject: "late invoices at Quarry",
    text: "Sounds interesting. Send me a time.",
    receivedAt: "2026-11-22T15:40:00Z",
    mailbox: "sam.rivera@tryexample.co",
    kind: "interested",
    summary: "Wants to talk",
    draft: "Hi Jon,\n\nGreat. Pick any time that suits you here: https://cal.example.com/sam/20min\n\nSam",
    answered: true,
  },
  { id: "sample-reply-3", from: "info@stone.example", subject: "late invoices at Stone", text: "Please remove me from your list.", receivedAt: "2026-11-21T09:02:00Z", mailbox: "sam@getexample.co", kind: "stop", summary: "Asked not to be emailed again", draft: null, answered: false },
  { id: "sample-reply-4", from: "kim@field.example", subject: "late invoices at Field", text: "I'm away until 2 December.", receivedAt: "2026-11-21T08:15:00Z", mailbox: "sam@getexample.co", kind: "out_of_office", summary: "Away until 2 December", draft: null, answered: false },
];

export function sampleCampaigns(): OutreachCampaign[] {
  return [
    {
      id: "00000000-0000-4000-8000-000000000001",
      name: "Agency owners, London",
      status: "sending",
      instantlyId: "sample",
      peopleCount: 120,
      senders: ["sam@getexample.co", "sam.rivera@tryexample.co"],
      dailyLimit: 40,
      timezone: "Europe/Isle_of_Man",
      emails: SAMPLE_EMAILS,
      error: null,
      createdAt: "2026-11-17T09:00:00Z",
      startedAt: "2026-11-17T09:05:00Z",
      stats: { people: 120, contacted: 96, sent: 214, replies: 9, bounced: 2, unsubscribed: 1, problem: null },
      replies: SAMPLE_REPLIES,
      meetings: [{ id: "sample-booking-1", email: "jon@quarry.example", start: "2026-11-26T14:00:00Z", status: "accepted", title: "20 minutes with Sam" }],
      versions: [
        { version: "A", sent: 48, replies: 3 },
        { version: "B", sent: 48, replies: 6 },
      ],
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      name: "Finance directors, test",
      status: "paused",
      instantlyId: "sample",
      peopleCount: 40,
      senders: ["sam@getexample.co"],
      dailyLimit: 20,
      timezone: "Europe/Isle_of_Man",
      emails: SAMPLE_EMAILS,
      error: null,
      createdAt: "2026-11-10T09:00:00Z",
      startedAt: "2026-11-10T09:05:00Z",
      stats: { people: 40, contacted: 40, sent: 98, replies: 1, bounced: 3, unsubscribed: 2, problem: null },
      replies: [],
      meetings: [],
    },
  ];
}
