import assert from "node:assert/strict";
import { test } from "node:test";
import { auditCampaigns, minorUnit, summarise, toCampaigns } from "./audit.ts";
import { checkDrafts } from "./draft-check.ts";
import type { Campaign } from "./types.ts";

const money = (amount: number) => `$${amount.toFixed(2)}`;
const campaign = (over: Partial<Campaign>): Campaign => ({
  id: "1",
  name: "C",
  status: "ACTIVE",
  effectiveStatus: "ACTIVE",
  objective: "OUTCOME_LEADS",
  dailyBudget: 50,
  spend: 0,
  impressions: 0,
  clicks: 0,
  leads: 0,
  purchases: 0,
  frequency: 1,
  ...over,
});

test("ads: joins Meta campaigns with insights, without double-counting leads", () => {
  const rows = [
    { id: "11", name: "Leads", status: "ACTIVE", effective_status: "ACTIVE", objective: "OUTCOME_LEADS", daily_budget: "5000" },
    { id: "22", name: "Awareness", status: "PAUSED", effective_status: "PAUSED", objective: "OUTCOME_AWARENESS" },
  ];
  const insights = [
    {
      campaign_id: "11",
      spend: "123.45",
      impressions: "1000",
      clicks: "20",
      frequency: "1.7",
      actions: [
        { action_type: "lead", value: "7" },
        { action_type: "offsite_conversion.fb_pixel_lead", value: "7" },
        { action_type: "link_click", value: "20" },
      ],
    },
  ];
  const [first, second] = toCampaigns(rows, insights, "USD");
  assert.equal(first.dailyBudget, 50);
  assert.equal(first.leads, 7, "lead and pixel lead are the same people");
  assert.equal(first.spend, 123.45);
  assert.equal(second.spend, 0);
  assert.equal(second.dailyBudget, null);
  assert.equal(toCampaigns(rows, insights, "JPY")[0].dailyBudget, 5000, "yen budgets have no cents");
  assert.equal(minorUnit("usd"), 100);
});

test("ads: the daily check flags waste, expensive leads, tired ads and winners", () => {
  const campaigns = [
    campaign({ id: "a", name: "Winner", spend: 300, leads: 20, impressions: 20_000, clicks: 400 }),
    campaign({ id: "b", name: "Waste", spend: 200, leads: 0, impressions: 9_000, clicks: 90 }),
    campaign({ id: "c", name: "Pricey", spend: 260, leads: 2, impressions: 8_000, clicks: 100, frequency: 5 }),
    campaign({ id: "d", name: "Brand", objective: "OUTCOME_AWARENESS", spend: 150, impressions: 60_000, clicks: 120 }),
  ];
  const findings = auditCampaigns(campaigns, money);
  const titles = findings.map((finding) => `${finding.campaignName}: ${finding.title}`);
  assert.equal(findings[0].severity, "high");
  assert.ok(titles.includes("Waste: Spending money with no leads"));
  assert.ok(titles.includes("Pricey: Leads cost much more than average"));
  assert.ok(titles.includes("Pricey: The same people keep seeing it"));
  assert.ok(titles.includes("Brand: Few people click"), "awareness campaigns aren't judged on leads");
  assert.ok(!titles.some((title) => title.startsWith("Brand: Spending")));
  const winner = findings.find((finding) => finding.campaignName === "Winner");
  assert.deepEqual(winner?.action, { type: "budget", from: 50, to: 60 });
  const pricey = findings.find((finding) => finding.campaignName === "Pricey" && finding.action?.type === "budget");
  assert.deepEqual(pricey?.action, { type: "budget", from: 50, to: 35 });
  assert.equal(auditCampaigns([campaign({ effectiveStatus: "PAUSED", spend: 500 })], money).length, 0, "paused campaigns aren't nagged");
  const summary = summarise(campaigns);
  assert.equal(summary.leads, 22);
  assert.equal(Math.round((summary.costPerLead ?? 0) * 100) / 100, 41.36);
});

test("ads: drafts that lean on unapproved facts are flagged", () => {
  const [ok, risky] = checkDrafts(
    [
      { angle: "a", primaryText: "", headline: "", description: "", claimsUsed: ["Free 14-day trial"] },
      { angle: "b", primaryText: "", headline: "", description: "", claimsUsed: ["free 14 day trial!", "Used by 10,000 teams"] },
    ],
    ["Free 14-day trial"],
  );
  assert.deepEqual(ok.unapproved, []);
  assert.deepEqual(risky.unapproved, ["Used by 10,000 teams"]);
});
