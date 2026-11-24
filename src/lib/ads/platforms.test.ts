import assert from "node:assert/strict";
import test from "node:test";
import { oauth1Header, oauth1Signature } from "./oauth1.ts";
import { describeTikTokError, toTikTokCampaigns } from "./tiktok.ts";
import { describeXError, looksLikeOAuth2ClientId, statsWindows, sumMetric, toXCampaigns } from "./x.ts";

test("x: OAuth 1.0a signature matches X's documented example", () => {
  const signature = oauth1Signature(
    "POST",
    "https://api.twitter.com/1.1/statuses/update.json",
    {
      status: "Hello Ladies + Gentlemen, a signed OAuth request!",
      include_entities: "true",
      oauth_consumer_key: "xvz1evFS4wEEPTGEFPHBog",
      oauth_nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
      oauth_signature_method: "HMAC-SHA1",
      oauth_timestamp: "1318622958",
      oauth_token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
      oauth_version: "1.0",
    },
    "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
    "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
  );
  assert.equal(signature, "hCtSmYh+iHYCEqBWrE7C7hYmtUk=");
  const header = oauth1Header("POST", "https://api.x.com/oauth/request_token", { consumerKey: "key", consumerSecret: "secret" }, {}, { oauth_callback: "https://merismos.io/api/connect/x/callback" }, { nonce: "n", timestamp: "1" });
  assert.match(header, /^OAuth oauth_callback="https%3A%2F%2Fmerismos\.io%2Fapi%2Fconnect%2Fx%2Fcallback", oauth_consumer_key="key", oauth_nonce="n"/);
  assert.match(header, /oauth_signature="[^"]+"/);
});

test("x: spots an OAuth 2.0 client ID put where the API Key belongs", () => {
  assert.equal(looksLikeOAuth2ClientId(Buffer.from("abcdefghijklmnop:1:ci").toString("base64")), true);
  assert.equal(looksLikeOAuth2ClientId("xvz1evFS4wEEPTGEFPHBog"), false);
});

test("x: 30 days of stats become five windows of at most 7 days, in whole hours", () => {
  const windows = statsWindows(30, new Date("2026-11-24T10:42:17Z"));
  assert.equal(windows.length, 5);
  assert.equal(windows[0].start, "2026-10-25T10:00:00Z");
  assert.equal(windows.at(-1)!.end, "2026-11-24T10:00:00Z");
  for (const window of windows) assert.ok(Date.parse(window.end) - Date.parse(window.start) <= 7 * 24 * 3600 * 1000);
});

test("x: campaigns add up their windows and only conversion campaigns count results", () => {
  assert.equal(sumMetric([1, 2, null, 3]), 6);
  assert.equal(sumMetric({ metric: [2, 3] }), 5);
  assert.equal(sumMetric({ post_engagement: [2], post_view: [1] }), 3);
  const campaigns = toXCampaigns(
    [
      { id: "8wku2", name: "Sign-ups", entity_status: "ACTIVE", effective_status: "RUNNING", daily_budget_amount_local_micro: 25_000_000 },
      { id: "9abc1", name: "Awareness", entity_status: "PAUSED", daily_budget_amount_local_micro: null },
      { id: "draft1", name: "Draft", entity_status: "DRAFT" },
    ],
    [{ campaign_id: "8wku2", objective: "WEBSITE_CONVERSIONS" }, { campaign_id: "9abc1", objective: "REACH" }],
    [
      { id: "8wku2", id_data: [{ metrics: { billed_charge_local_micro: [120_500_000], impressions: [4000], clicks: [80], conversion_sign_ups: { metric: [6] } } }] },
      { id: "8wku2", id_data: [{ metrics: { billed_charge_local_micro: [79_500_000], impressions: [1000], clicks: [20], conversion_sign_ups: { metric: [2] } } }] },
    ],
  );
  assert.equal(campaigns.length, 2, "drafts are left out");
  const [signups, awareness] = campaigns;
  assert.equal(signups.spend, 200);
  assert.equal(signups.impressions, 5000);
  assert.equal(signups.leads, 8);
  assert.equal(signups.dailyBudget, 25);
  assert.equal(signups.objective, "CONVERSIONS");
  assert.equal(signups.effectiveStatus, "ACTIVE");
  assert.equal(awareness.status, "PAUSED");
  assert.equal(awareness.objective, "");
  assert.equal(awareness.dailyBudget, null);
});

test("x: errors become one plain sentence", () => {
  assert.equal(describeXError(401, { errors: [{ code: "UNAUTHORIZED_ACCESS" }] }).expired, true);
  assert.match(describeXError(403, { errors: [{ code: "UNAUTHORIZED_CLIENT_APPLICATION" }] }).message, /hasn't approved/);
  assert.match(describeXError(403, { errors: [{ code: "READONLY_CLIENT_APPLICATION" }] }).message, /Read and write/);
  assert.match(describeXError(429, {}).message, /rate limit/);
});

test("tiktok: campaigns join with their report and speak the screen's words", () => {
  const campaigns = toTikTokCampaigns(
    [
      { campaign_id: 1801, campaign_name: "Leads · Lookalike", operation_status: "ENABLE", secondary_status: "CAMPAIGN_STATUS_ENABLE", objective_type: "LEAD_GENERATION", budget_mode: "BUDGET_MODE_DAY", budget: 50 },
      { campaign_id: 1802, campaign_name: "Traffic", operation_status: "DISABLE", secondary_status: "CAMPAIGN_STATUS_DISABLE", objective_type: "TRAFFIC", budget_mode: "BUDGET_MODE_INFINITE", budget: 0 },
      { campaign_id: 1803, campaign_name: "Over budget", operation_status: "ENABLE", secondary_status: "CAMPAIGN_STATUS_BUDGET_EXCEED", objective_type: "WEB_CONVERSIONS", budget_mode: "BUDGET_MODE_TOTAL", budget: 900 },
      { campaign_id: 1804, campaign_name: "Gone", operation_status: "DELETE", secondary_status: "CAMPAIGN_STATUS_DELETE" },
    ],
    [
      { dimensions: { campaign_id: "1801" }, metrics: { spend: "412.50", impressions: "90000", clicks: "1100", conversion: "33", frequency: "1.80" } },
      { dimensions: { campaign_id: "1803" }, metrics: { spend: "120.00", impressions: "20000", clicks: "150", conversion: "0" } },
    ],
  );
  assert.equal(campaigns.length, 3, "deleted campaigns are left out");
  const byId = Object.fromEntries(campaigns.map((campaign) => [campaign.id, campaign]));
  assert.equal(campaigns[0].id, "1801", "biggest spend first");
  assert.equal(byId["1801"].status, "ACTIVE");
  assert.equal(byId["1801"].spend, 412.5);
  assert.equal(byId["1801"].leads, 33);
  assert.equal(byId["1801"].dailyBudget, 50);
  assert.equal(byId["1801"].frequency, 1.8);
  assert.equal(byId["1802"].status, "PAUSED");
  assert.equal(byId["1802"].dailyBudget, null);
  assert.equal(byId["1803"].effectiveStatus, "BUDGET_EXCEED");
  assert.equal(byId["1803"].dailyBudget, null, "a lifetime budget isn't a daily one");
});

test("tiktok: errors become one plain sentence", () => {
  assert.equal(describeTikTokError(40105, "Access token is incorrect or has been revoked.").expired, true);
  assert.match(describeTikTokError(40100, "Requests made too frequently").message, /rate limit/);
  assert.match(describeTikTokError(40001, "No permission to operate advertiser").message, /permission/);
  assert.match(describeTikTokError(40002, "budget: must be at least 50").message, /budget: must be at least 50/);
});
