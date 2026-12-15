import assert from "node:assert/strict";
import { test } from "node:test";
import { daysRunning, isSameAdvertiser, pickAds, toLibraryAd, type LibraryAd } from "./competitor-ads-rules.ts";

const now = new Date("2026-12-15T12:00:00Z");
const ad = (id: string, pageName: string, body: string, startedAt: string | null): LibraryAd => ({
  id,
  pageName,
  bodies: [body],
  titles: [],
  descriptions: [],
  startedAt,
  platforms: ["FACEBOOK"],
  libraryUrl: `https://www.facebook.com/ads/library/?id=${id}`,
});

test("isSameAdvertiser matches the advertiser, not pages that mention them", () => {
  assert.equal(isSameAdvertiser("Acme Ltd", "Acme"), true);
  assert.equal(isSameAdvertiser("ACME", "acme ltd."), true);
  assert.equal(isSameAdvertiser("Acme UK", "Acme"), true);
  assert.equal(isSameAdvertiser("Café Noir", "Cafe Noir"), true);
  assert.equal(isSameAdvertiser("Acme Reviews and Deals Daily", "Acme"), false);
  assert.equal(isSameAdvertiser("Best of Acme", "Acme"), false);
  assert.equal(isSameAdvertiser("Ab", "Ab"), false);
  assert.equal(isSameAdvertiser("", "Acme"), false);
});

test("daysRunning counts whole days and ignores bad dates", () => {
  assert.equal(daysRunning("2026-12-01T00:00:00Z", now), 14);
  assert.equal(daysRunning("2027-01-01", now), 0);
  assert.equal(daysRunning("not a date", now), null);
  assert.equal(daysRunning(null, now), null);
});

test("pickAds keeps the competitor's own ads, longest-running first, without repeats", () => {
  const picked = pickAds(
    [
      ad("1", "Acme", "Fast delivery", "2026-12-10"),
      ad("2", "Acme", "Ten years of service", "2026-06-01"),
      ad("3", "Acme", "Fast delivery!", "2026-11-01"),
      ad("4", "Someone Else", "Better than Acme", "2025-01-01"),
      ad("5", "Acme", "No date", null),
    ],
    "Acme",
    now,
  );
  assert.deepEqual(picked.map((item) => item.id), ["2", "1", "5"]);
  assert.equal(picked[0].days, 197);
  assert.equal(pickAds([ad("1", "Acme", "a", null), ad("2", "Acme", "b", null)], "Acme", now, 1).length, 1);
});

test("toLibraryAd reads Meta's fields and never keeps the snapshot link", () => {
  const read = toLibraryAd({
    id: "123",
    page_name: "Acme",
    ad_creative_bodies: ["  Hello  ", "", 7],
    ad_creative_link_titles: ["Title"],
    ad_delivery_start_time: "2026-12-01",
    publisher_platforms: ["FACEBOOK", "INSTAGRAM"],
    ad_snapshot_url: "https://www.facebook.com/ads/archive/render_ad/?id=123&access_token=SECRET",
  });
  assert.ok(read);
  assert.deepEqual(read.bodies, ["Hello"]);
  assert.deepEqual(read.platforms, ["FACEBOOK", "INSTAGRAM"]);
  assert.equal(read.libraryUrl, "https://www.facebook.com/ads/library/?id=123");
  assert.equal(JSON.stringify(read).includes("SECRET"), false);
  assert.equal(toLibraryAd({ id: 5, page_name: "Acme" }), null);
});
