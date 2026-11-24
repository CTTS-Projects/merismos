import assert from "node:assert/strict";
import test from "node:test";
import type { AdsCheck } from "../ads/types.ts";
import { combine, weekChange } from "../dashboard.ts";
import { keepFoundLink } from "./links.ts";
import { evidence, readiness, type PlanInputs } from "./readiness.ts";

function check(platform: AdsCheck["platform"], currency: string, spend: number, leads: number, daily: { date: string; spend: number; results: number }[]): AdsCheck {
  return {
    mode: "live",
    platform,
    accountId: "a",
    accountName: "A",
    currency,
    days: 30,
    checkedAt: "",
    campaigns: [],
    summary: { spend, impressions: 0, clicks: 0, leads, purchases: 0, costPerLead: leads ? spend / leads : null, clickRate: null },
    findings: [],
    sales: null,
    daily,
  };
}

test("content: only links the search actually returned are kept", () => {
  const text = "A thread took off: https://x.com/someone/status/123. Also see https://blog.example.com/post";
  assert.equal(keepFoundLink("https://x.com/someone/status/123.", text, []), "https://x.com/someone/status/123");
  assert.equal(keepFoundLink("https://x.com/made-up/status/999", text, []), null);
  assert.equal(keepFoundLink("https://news.example.org/a", text, [{ url: "https://news.example.org/a/", title: "" }]), "https://news.example.org/a");
  assert.equal(keepFoundLink("http://blog.example.com/post", text, []), null, "https only");
  assert.equal(keepFoundLink("", text, []), null);
});

test("home: platforms in the main currency add up day by day; others are named", () => {
  const combined = combine([
    check("meta", "USD", 300, 10, [
      { date: "2026-11-23", spend: 100, results: 4 },
      { date: "2026-11-24", spend: 200, results: 6 },
    ]),
    check("google", "USD", 100, 2, [{ date: "2026-11-24", spend: 100, results: 2 }]),
    check("tiktok", "EUR", 50, 1, []),
  ])!;
  assert.equal(combined.currency, "USD");
  assert.equal(combined.spend, 400);
  assert.equal(combined.results, 12);
  assert.deepEqual(combined.points, [
    { date: "2026-11-23", spend: 100, results: 4 },
    { date: "2026-11-24", spend: 300, results: 8 },
  ]);
  assert.deepEqual(combined.leftOut, ["TikTok"]);
  assert.equal(combined.platforms[0].platform, "meta");
  assert.equal(combine([]), null);
});

test("home: last week against the week before", () => {
  const points = Array.from({ length: 14 }, (_, index) => ({ date: `d${index}`, spend: index < 7 ? 10 : 15, results: 1 }));
  assert.equal(weekChange(points, "spend"), 0.5);
  assert.equal(weekChange(points, "results"), 0);
  assert.equal(weekChange(points.slice(0, 10), "spend"), null);
});

test("best-seller: readiness ticks what's in place and the evidence names its sources", () => {
  const inputs: PlanInputs = {
    company: "Example Co",
    summary: "Invoicing",
    buyer: "Agencies",
    segments: [],
    approvedClaims: ["A", "B", "C"],
    neverClaim: [],
    profileApproved: true,
    customers: null,
    competitors: null,
    visibility: null,
    tracking: null,
    ads: [check("meta", "USD", 300, 10, [])],
    content: null,
  };
  const items = readiness(inputs);
  const done = Object.fromEntries(items.map((item) => [item.key, item.done]));
  assert.equal(items.length, 8);
  assert.equal(done.profile, true);
  assert.equal(done.facts, true);
  assert.equal(done.ads, true);
  assert.equal(done.customers, false);
  assert.equal(done.visibility, false);
  const written = evidence(inputs);
  assert.match(written.text, /Approved facts:\n- A\n- B\n- C/);
  assert.deepEqual(written.basedOn, ["Your business profile", "Facebook and Instagram ad results"]);
});
