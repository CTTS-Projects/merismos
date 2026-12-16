import assert from "node:assert/strict";
import test from "node:test";
import { cleanMediaKit, datelineFor, isEmail, mediaKitMissing, mediaKitSlug, pitchMailto, releaseBody, releaseText, type PressRelease } from "./rules.ts";

const release: PressRelease = {
  headline: "Acme opens in Manchester",
  subhead: "A second studio from January.",
  dateline: datelineFor("Manchester", "2026-12-16"),
  paragraphs: ["Acme will open a studio.", "Bookings open this week."],
  quote: { text: "People want to meet in person.", by: "Sam Lee, founder" },
  about: "Acme designs brands.",
  contact: "press@acme.example",
  claimsUsed: [],
  unapproved: [],
};

test("publicity: the release follows the newswire format", () => {
  assert.equal(release.dateline, "MANCHESTER, 16 December 2026");
  assert.equal(datelineFor("", "2026-01-05"), "5 January 2026");
  const text = releaseText(release);
  assert.ok(text.startsWith("FOR IMMEDIATE RELEASE\n\nAcme opens in Manchester\nA second studio from January."));
  assert.match(text, /MANCHESTER, 16 December 2026 — Acme will open a studio\./);
  assert.match(text, /“People want to meet in person\.” said Sam Lee, founder\./);
  assert.ok(text.endsWith("###"));
  assert.doesNotMatch(text, /\n\n\n/);
});

test("publicity: pitches open in the owner's own email, kept short enough for mail apps", () => {
  const link = pitchMailto("alex@news.example", "A story idea", "Hi Alex,\n\nShort pitch & more.");
  assert.equal(link, "mailto:alex%40news.example?subject=A%20story%20idea&body=Hi%20Alex%2C%0A%0AShort%20pitch%20%26%20more.");
  assert.ok(decodeURIComponent(pitchMailto("a@b.co", "s", "word ".repeat(1000)).split("body=")[1]).length <= 1801);
  assert.equal(isEmail("alex@news.example"), true);
  assert.equal(isEmail("alex at news"), false);
  assert.equal(isEmail("a@b"), false);
});

test("publicity: the media kit only lists approved facts and https links", () => {
  const approved = ["Founded in 2019", "Works with 120 small businesses"];
  const kit = cleanMediaKit({ oneLiner: "  Brand design  ", facts: ["founded in 2019", "Made up award"], contact: { email: "press@acme.example" }, links: [{ label: "", url: "https://www.linkedin.com/company/acme" }] }, approved);
  assert.ok(!("error" in kit));
  if ("error" in kit) return;
  assert.equal(kit.oneLiner, "Brand design");
  assert.deepEqual(kit.facts, ["Founded in 2019"]);
  assert.deepEqual(kit.links, [{ label: "linkedin.com", url: "https://www.linkedin.com/company/acme" }]);
  assert.deepEqual(mediaKitMissing(kit), ["the About text"]);
  assert.ok("error" in cleanMediaKit({ links: [{ label: "x", url: "javascript:alert(1)" }] }, approved));
  assert.ok("error" in cleanMediaKit({ contact: { email: "not an email" } }, approved));
});

test("publicity: media kit addresses always fit the database's rule", () => {
  const rule = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;
  for (const name of ["Acme Studio", "Café & Co.", "X", "", "a".repeat(200)]) assert.match(mediaKitSlug(name), rule, name);
  assert.equal(mediaKitSlug("Acme Studio"), "acme-studio");
  assert.equal(mediaKitSlug("Acme Studio", "Ab12"), "acme-studio-ab12");
});

test("publicity: the media kit's latest news is just the story", () => {
  const body = releaseBody(release);
  assert.ok(body.startsWith("MANCHESTER, 16 December 2026 — Acme will open a studio."));
  assert.doesNotMatch(body, /FOR IMMEDIATE RELEASE|###|Media contact/);
  assert.match(body, /said Sam Lee, founder\.$/);
});
