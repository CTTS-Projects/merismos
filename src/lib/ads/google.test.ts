import assert from "node:assert/strict";
import test from "node:test";
import { budgetMicros, describeGoogleError, formatAccountId, parseAccountId, toGoogleCampaigns } from "./google.ts";

test("google: account IDs carry the manager account when there is one", () => {
  assert.deepEqual(parseAccountId("1234567890"), { customerId: "1234567890", loginCustomerId: null });
  assert.deepEqual(parseAccountId("1234567890:9876543210"), { customerId: "1234567890", loginCustomerId: "9876543210" });
  assert.equal(parseAccountId("123-456-7890"), null);
  assert.equal(parseAccountId("act_123"), null);
  assert.equal(formatAccountId({ customerId: "1234567890", loginCustomerId: "1234567890" }), "1234567890");
  assert.equal(formatAccountId({ customerId: "1234567890", loginCustomerId: "9876543210" }), "1234567890:9876543210");
});

test("google: campaigns join with their numbers in the screen's words", () => {
  const campaigns = toGoogleCampaigns(
    [
      { campaign: { id: "1", name: "Search · Brand", status: "ENABLED", servingStatus: "SERVING", advertisingChannelType: "SEARCH", biddingStrategyType: "MAXIMIZE_CONVERSIONS" }, campaignBudget: { resourceName: "customers/1234567890/campaignBudgets/9", amountMicros: "25000000", explicitlyShared: false } },
      { campaign: { id: "2", name: "Display", status: "PAUSED", advertisingChannelType: "DISPLAY", biddingStrategyType: "MANUAL_CPC" }, campaignBudget: { resourceName: "customers/1234567890/campaignBudgets/8", amountMicros: "10000000", explicitlyShared: true } },
      { campaign: { id: "3", name: "Old promo", status: "ENABLED", servingStatus: "ENDED", advertisingChannelType: "SEARCH" } },
    ],
    [{ campaign: { id: "1" }, metrics: { costMicros: "412500000", impressions: "9000", clicks: "450", conversions: 11.6 } }],
  );
  const [brand, display, ended] = [campaigns.find((c) => c.id === "1")!, campaigns.find((c) => c.id === "2")!, campaigns.find((c) => c.id === "3")!];
  assert.equal(campaigns[0].id, "1", "biggest spend first");
  assert.equal(brand.status, "ACTIVE");
  assert.equal(brand.effectiveStatus, "ACTIVE");
  assert.equal(brand.objective, "CONVERSIONS");
  assert.equal(brand.spend, 412.5);
  assert.equal(brand.leads, 12);
  assert.equal(brand.dailyBudget, 25);
  assert.equal(brand.budgetResource, "customers/1234567890/campaignBudgets/9");
  assert.equal(display.status, "PAUSED");
  assert.equal(display.dailyBudget, null, "a shared budget isn't changed from one campaign");
  assert.equal(display.budgetResource, null);
  assert.equal(display.objective, "DISPLAY");
  assert.equal(ended.status, "ACTIVE");
  assert.equal(ended.effectiveStatus, "ENDED");
  assert.equal(ended.spend, 0);
});

test("google: budgets are whole cents, or whole units for yen-like currencies", () => {
  assert.equal(budgetMicros(28.004, "USD"), 28_000_000);
  assert.equal(budgetMicros(12.345, "EUR"), 12_350_000);
  assert.equal(budgetMicros(1500.4, "JPY"), 1_500_000_000);
});

test("google: errors become one plain sentence", () => {
  const failure = (errorCode: Record<string, string>, message = "x") => ({ error: { code: 403, message, details: [{ errors: [{ errorCode, message }] }] } });
  assert.equal(describeGoogleError(401, {}).expired, true);
  assert.match(describeGoogleError(403, failure({ authorizationError: "CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION" })).message, /Explorer access/);
  assert.match(describeGoogleError(403, failure({ authorizationError: "USER_PERMISSION_DENIED" })).message, /can't open that ad account/);
  assert.match(describeGoogleError(403, { error: { code: 403, message: "Google Ads API has not been used in project 123 before or it is disabled." } }).message, /switched off/);
  assert.match(describeGoogleError(429, failure({ quotaError: "RESOURCE_EXHAUSTED" })).message, /daily limit/);
  assert.equal(describeGoogleError(403, failure({ authorizationError: "USER_PERMISSION_DENIED" })).expired, false);
});

test("google: a refused login says why instead of calling it expired", () => {
  const unauthenticated = (authenticationError: string) => ({ error: { code: 401, message: "Request is missing required authentication credential.", status: "UNAUTHENTICATED", details: [{ errors: [{ errorCode: { authenticationError }, message: "m" }] }] } });
  const noAds = describeGoogleError(401, unauthenticated("NOT_ADS_USER"));
  assert.equal(noAds.expired, false);
  assert.match(noAds.message, /doesn't have a Google Ads account/);
  assert.match(describeGoogleError(401, unauthenticated("TWO_STEP_VERIFICATION_NOT_ENROLLED")).message, /2-Step Verification/);
  const other = describeGoogleError(401, unauthenticated("ORGANIZATION_NOT_APPROVED"));
  assert.equal(other.expired, false);
  assert.match(other.message, /ORGANIZATION_NOT_APPROVED/);
  assert.equal(describeGoogleError(401, unauthenticated("OAUTH_TOKEN_EXPIRED")).expired, true);
  assert.equal(describeGoogleError(401, unauthenticated("OAUTH_TOKEN_REVOKED")).expired, true);
});
