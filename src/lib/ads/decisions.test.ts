import assert from "node:assert/strict";
import test from "node:test";
import { fillDays } from "./audit.ts";
import { countVerdicts, decideCampaigns } from "./decisions.ts";
import type { Campaign } from "./types.ts";
import { xDailyFromHourly } from "./x.ts";

const money = (amount: number) => `$${amount.toFixed(2)}`;

function campaign(values: Partial<Campaign> & { id: string }): Campaign {
  return { name: values.id, status: "ACTIVE", effectiveStatus: "ACTIVE", objective: "OUTCOME_LEADS", dailyBudget: 40, spend: 0, impressions: 20_000, clicks: 200, leads: 0, purchases: 0, frequency: 2, ...values };
}

test("decisions: pause the waste, revise the tired, scale the cheap, keep the rest", () => {
  const decisions = decideCampaigns(
    [
      campaign({ id: "winner", spend: 600, leads: 30, clicks: 400 }),
      campaign({ id: "average", spend: 500, leads: 14, clicks: 220 }),
      campaign({ id: "waste", spend: 300, leads: 0, clicks: 150 }),
      campaign({ id: "tired", spend: 400, leads: 9, frequency: 5.2 }),
      campaign({ id: "new", spend: 12, impressions: 600, clicks: 5 }),
      campaign({ id: "paused-good", status: "PAUSED", effectiveStatus: "PAUSED", spend: 200, leads: 10 }),
    ],
    money,
  );
  const verdict = Object.fromEntries(decisions.map((decision) => [decision.campaignId, decision.verdict]));
  assert.equal(verdict.waste, "pause");
  assert.equal(verdict.tired, "revise");
  assert.equal(verdict.winner, "scale");
  assert.equal(verdict.average, "keep");
  assert.equal(verdict.new, "wait");
  assert.equal(verdict["paused-good"], "off");
  assert.equal(decisions[0].campaignId, "waste", "what costs money comes first");

  const waste = decisions.find((decision) => decision.campaignId === "waste")!;
  assert.deepEqual(waste.action, { type: "pause" });
  assert.match(waste.headline, /\$300\.00 spent and not one lead/);
  assert.ok(waste.reasons.length >= 2 && waste.reasons.length <= 4);

  const winner = decisions.find((decision) => decision.campaignId === "winner")!;
  assert.deepEqual(winner.action, { type: "budget", from: 40, to: 48 });
  const tired = decisions.find((decision) => decision.campaignId === "tired")!;
  assert.equal(tired.action?.type, "revise");
  assert.equal(decisions.find((decision) => decision.campaignId === "paused-good")!.action?.type, "resume");
  assert.deepEqual(countVerdicts(decisions), { pause: 1, revise: 1, scale: 1, keep: 1, wait: 1, off: 1 });
});

test("decisions: ads nobody clicks get revised, with conversions wording on other platforms", () => {
  const decisions = decideCampaigns(
    [
      campaign({ id: "a", objective: "CONVERSIONS", spend: 500, leads: 20, impressions: 20_000, clicks: 400 }),
      campaign({ id: "b", objective: "CONVERSIONS", spend: 400, leads: 15, impressions: 40_000, clicks: 60 }),
    ],
    money,
    { one: "conversion", many: "conversions" },
  );
  const ignored = decisions.find((decision) => decision.campaignId === "b")!;
  assert.equal(ignored.verdict, "revise");
  assert.match(ignored.headline, /click/);
  assert.ok(ignored.reasons.some((reason) => /per conversion/.test(reason)));
});

test("daily: missing days become zeros, oldest first", () => {
  const days = fillDays(
    [
      { date: "2026-11-23", spend: 10, results: 1 },
      { date: "2026-11-23", spend: 5, results: 1 },
      { date: "2026-11-21", spend: 3, results: 0 },
    ],
    4,
    "2026-11-24",
  );
  assert.deepEqual(days, [
    { date: "2026-11-21", spend: 3, results: 0 },
    { date: "2026-11-22", spend: 0, results: 0 },
    { date: "2026-11-23", spend: 15, results: 2 },
    { date: "2026-11-24", spend: 0, results: 0 },
  ]);
});

test("x: hourly account stats add up per day", () => {
  const hourly = Array.from({ length: 48 }, (_, hour) => (hour < 24 ? 1_000_000 : 2_000_000));
  const signUps = Array.from({ length: 48 }, (_, hour) => (hour === 30 ? 2 : 0));
  const days = xDailyFromHourly([{ start: "2026-11-22T00:00:00Z", metrics: { billed_charge_local_micro: hourly, conversion_sign_ups: { metric: signUps } } }], 3, "2026-11-24");
  assert.deepEqual(days, [
    { date: "2026-11-22", spend: 24, results: 0 },
    { date: "2026-11-23", spend: 48, results: 2 },
    { date: "2026-11-24", spend: 0, results: 0 },
  ]);
});
