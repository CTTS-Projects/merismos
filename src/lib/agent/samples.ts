import type { AgentTask } from "../data/agent.ts";
import type { RunSummary } from "./rules.ts";

/** What the Agent page shows before sign-in: an example of a normal morning. */

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const daysAhead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const task = (fields: Partial<AgentTask> & Pick<AgentTask, "id" | "area" | "kind" | "title">): AgentTask => ({
  status: "waiting",
  reason: "",
  detail: {},
  key: fields.id,
  dueAt: null,
  auto: false,
  result: null,
  createdAt: hoursAgo(2),
  decidedAt: null,
  ...fields,
});

export function sampleTasks(): { waiting: AgentTask[]; upcoming: AgentTask[]; recent: AgentTask[] } {
  return {
    waiting: [
      task({
        id: "sample-1",
        area: "outreach",
        kind: "answer",
        title: "Has a question: maria@harbour.example",
        reason: "Has 15 overdue invoices; asks if it works with Xero",
        detail: { from: "maria@harbour.example", mailbox: "sam@getexample.co", campaignName: "Agency owners, London", said: "Hi Sam, this is timely. We have about 15 invoices overdue right now. Does it work with Xero?", draft: "Hi Maria,\n\nThanks for the quick reply. I'd rather check your Xero setup with you than guess, so here's a 20-minute slot: https://cal.example.com/sam/20min\n\nSam" },
      }),
      task({
        id: "sample-2",
        area: "ads",
        kind: "ads_pause",
        title: "Pause “Retargeting, broad” on Facebook",
        reason: "Pause it: $412 spent and not one lead. Your other campaigns get a lead for about $38, so this has had the money for 10 of them.",
        detail: { platform: "meta", campaignName: "Retargeting, broad", change: { type: "pause" } },
      }),
      task({
        id: "sample-3",
        area: "ads",
        kind: "ads_scale",
        title: "Raise “Search, brand” on Google to 60 a day",
        reason: "Give it more: your cheapest leads, at $21 each. A 20% budget increase usually brings more leads at a similar cost.",
        detail: { platform: "google", campaignName: "Search, brand", change: { type: "budget", from: 50, to: 60 }, currency: "USD" },
      }),
    ],
    upcoming: [
      task({ id: "sample-4", area: "outreach", kind: "follow_up", title: "Write to tom@field.example again", reason: "They said to get back in touch then: busy until the new quarter", dueAt: daysAhead(18), detail: { from: "tom@field.example" } }),
    ],
    recent: [
      task({ id: "sample-6", area: "outreach", kind: "meeting", status: "done", auto: true, title: "jon@quarry.example booked a meeting", result: "Seen in Cal.com.", createdAt: hoursAgo(6), decidedAt: hoursAgo(6) }),
      task({ id: "sample-5", area: "outreach", kind: "answer", status: "done", auto: true, title: "Interested: jon@quarry.example", result: "Sent on its own.", createdAt: hoursAgo(20), decidedAt: hoursAgo(20) }),
      task({ id: "sample-7", area: "outreach", kind: "pause_campaign", status: "done", auto: true, title: "Pause “Finance directors, test”", reason: "8% of emails bounced. Above 3% hurts every mailbox you send from.", result: "Paused on its own.", createdAt: hoursAgo(30), decidedAt: hoursAgo(30) }),
    ],
  };
}

export function sampleLastRun(): RunSummary {
  return { at: hoursAgo(2), trigger: "schedule", done: ["Answered jon@quarry.example (interested) in “Agency owners, London”."], asked: ["Has a question: maria@harbour.example", "Pause “Retargeting, broad” on Facebook", "Raise “Search, brand” on Google to 60 a day"], problems: [], waiting: 3 };
}
