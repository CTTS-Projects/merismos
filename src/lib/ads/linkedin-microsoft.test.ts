import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { describeLinkedInError, linkedinDateRange, toLinkedInCampaigns } from "./linkedin.ts";
import { describeMicrosoftError, microsoftDaily, parseMicrosoftAccount, readReportCsv, toMicrosoftCampaigns } from "./microsoft.ts";
import { firstFileInZip } from "./unzip.ts";

/** A one-file ZIP, built by hand the way the format describes it (CRC left at 0: the reader doesn't check it). */
function zipOf(name: string, content: string, deflate: boolean): Buffer {
  const nameBytes = Buffer.from(name, "utf8");
  const raw = Buffer.from(content, "utf8");
  const data = deflate ? deflateRawSync(raw) : raw;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(deflate ? 8 : 0, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(deflate ? 8 : 0, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(raw.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt32LE(0, 42);
  const centralAt = local.length + nameBytes.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBytes.length, 12);
  end.writeUInt32LE(centralAt, 16);
  return Buffer.concat([local, nameBytes, data, central, nameBytes, end]);
}

test("unzip: reads a deflated and a stored report file", () => {
  const csv = '"TimePeriod","CampaignId"\r\n"2026-12-01","123"\r\n';
  for (const deflate of [true, false]) {
    const file = firstFileInZip(zipOf("report.csv", csv, deflate));
    assert.equal(file?.name, "report.csv");
    assert.equal(file?.data.toString("utf8"), csv);
  }
  assert.equal(firstFileInZip(Buffer.from("not a zip at all, just text")), null);
});

test("linkedin: errors become plain sentences and say when to reconnect", () => {
  assert.equal(describeLinkedInError(401, null).expired, true);
  assert.match(describeLinkedInError(403, { message: "Not enough permissions" }).message, /Campaign Manager/);
  assert.match(describeLinkedInError(426, null).message, /LINKEDIN_API_VERSION/);
  assert.match(describeLinkedInError(429, null).message, /rate limit/);
  assert.equal(describeLinkedInError(400, { message: "Bad field" }).expired, false);
  assert.match(describeLinkedInError(400, { message: "Bad field" }).message, /Bad field/);
});

test("linkedin: the date range covers the last N days, both ends included", () => {
  assert.equal(linkedinDateRange(30, new Date("2026-12-15T10:00:00Z")), "(start:(year:2026,month:11,day:16),end:(year:2026,month:12,day:15))");
  assert.equal(linkedinDateRange(1, new Date("2026-01-01T00:00:00Z")), "(start:(year:2026,month:1,day:1),end:(year:2026,month:1,day:1))");
});

test("linkedin: campaigns join their numbers; leads count form fills and site conversions", () => {
  const campaigns = toLinkedInCampaigns(
    [
      { id: 11, name: "Founders", status: "ACTIVE", objectiveType: "LEAD_GENERATION", dailyBudget: { amount: "50.00", currencyCode: "USD" } },
      { id: 12, name: "Old test", status: "PAUSED", objectiveType: "WEBSITE_VISIT" },
      { id: 13, name: "Removed", status: "REMOVED" },
      { id: 14, name: "Draft", status: "DRAFT" },
    ],
    [{ pivotValues: ["urn:li:sponsoredCampaign:11"], costInLocalCurrency: "120.5", impressions: 9000, clicks: 80, oneClickLeads: 4, externalWebsiteConversions: 2 }],
  );
  assert.deepEqual(campaigns.map((item) => item.id), ["11", "12"]);
  assert.equal(campaigns[0].spend, 120.5);
  assert.equal(campaigns[0].leads, 6);
  assert.equal(campaigns[0].dailyBudget, 50);
  assert.equal(campaigns[1].status, "PAUSED");
  assert.equal(campaigns[1].spend, 0);
  assert.equal(campaigns[1].dailyBudget, null);
});

test("microsoft: account ids keep the customer and the account", () => {
  assert.deepEqual(parseMicrosoftAccount("251186883:180538910"), { customerId: "251186883", accountId: "180538910" });
  assert.equal(parseMicrosoftAccount("180538910"), null);
  assert.equal(parseMicrosoftAccount("1:2"), null);
});

test("microsoft: error codes are found wherever they sit in the answer", () => {
  assert.equal(describeMicrosoftError(400, { OperationErrors: [{ Code: 109, ErrorCode: "AuthenticationTokenExpired", Message: "expired" }] }).expired, true);
  assert.equal(describeMicrosoftError(401, null).expired, true);
  assert.match(describeMicrosoftError(400, { Errors: [{ ErrorCode: "InvalidCredentials" }] }).message, /developer token/);
  assert.match(describeMicrosoftError(400, { PartialErrors: [{ Code: 1159, Message: "shared" }] }).message, /shares its budget/);
  assert.match(describeMicrosoftError(429, {}).message, /rate limit/);
  assert.match(describeMicrosoftError(400, { BatchErrors: [{ Code: 1, Message: "Name is too long" }] }).message, /Name is too long/);
  assert.equal(describeMicrosoftError(400, { BatchErrors: [{ Code: 1 }] }).expired, false);
});

const REPORT = [
  "﻿\"TimePeriod\",\"CampaignId\",\"CampaignName\",\"Spend\",\"Impressions\",\"Clicks\",\"ConversionsQualified\"",
  '"2026-12-13","501","Brand","1,204.50","10000","300","12.00"',
  '"2026-12-14","501","Brand","10.25","900","20","1.00"',
  '"2026-12-14","502","Generic","5.00","400","8","0.00"',
  '"©2026 Microsoft Corporation. All rights reserved."',
].join("\r\n");

test("microsoft: reads the report CSV, skipping notes that aren't campaign rows", () => {
  const rows = readReportCsv(REPORT);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].TimePeriod, "2026-12-13");
  assert.equal(rows[0].Spend, "1,204.50");
  assert.deepEqual(readReportCsv(""), []);
});

test("microsoft: campaigns add up their days; shared budgets aren't shown as daily", () => {
  const campaigns = toMicrosoftCampaigns(
    [
      { Id: 501, Name: "Brand", Status: "Active", DailyBudget: 40, BudgetType: "DailyBudgetStandard", BudgetId: null, CampaignType: "Search" },
      { Id: 502, Name: "Generic", Status: "Paused", DailyBudget: 25, BudgetType: "DailyBudgetStandard", BudgetId: 9001, CampaignType: "Search" },
      { Id: 503, Name: "Gone", Status: "Deleted" },
      { Id: 504, Name: "Starved", Status: "BudgetPaused", DailyBudget: 5, BudgetType: "DailyBudgetAccelerated" },
    ],
    readReportCsv(REPORT),
  );
  assert.deepEqual(campaigns.map((item) => item.id), ["501", "502", "504"]);
  assert.equal(campaigns[0].spend, 1214.75);
  assert.equal(campaigns[0].leads, 13);
  assert.equal(campaigns[0].dailyBudget, 40);
  assert.equal(campaigns[0].budgetResource, null);
  assert.equal(campaigns[1].status, "PAUSED");
  assert.equal(campaigns[1].dailyBudget, null);
  assert.equal(campaigns[1].budgetResource, "9001");
  assert.equal(campaigns[2].effectiveStatus, "OUT_OF_BUDGET");
  assert.equal(campaigns[2].dailyBudget, 5);
});

test("microsoft: daily totals cover every day, with gaps as zero", () => {
  const daily = microsoftDaily(readReportCsv(REPORT), 3, "2026-12-14");
  assert.deepEqual(daily, [
    { date: "2026-12-12", spend: 0, results: 0 },
    { date: "2026-12-13", spend: 1204.5, results: 12 },
    { date: "2026-12-14", spend: 15.25, results: 1 },
  ]);
});
