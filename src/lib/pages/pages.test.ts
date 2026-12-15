import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseVersion, cleanSource, cleanVersion, compareVersions, isSlug, makeSlug, normalCdf, sourceLabel } from "./rules.ts";

test("pages: addresses are short, plain and valid", () => {
  assert.equal(makeSlug("Acme Ltd: Invoice reminders for agencies", "K3x9"), "acme-invoice-reminders-agencies-k3x9");
  assert.equal(makeSlug("Café Crème", "ab12"), "cafe-creme-ab12");
  assert.equal(makeSlug("!!!", "ab12"), "page-ab12");
  const long = makeSlug("word ".repeat(40), "ab12");
  assert.ok(isSlug(long) && long.length <= 60, long);
  assert.ok(!isSlug("-bad"));
  assert.ok(!isSlug("Bad"));
});

test("pages: a version needs a headline, a point and button text, and is trimmed to size", () => {
  assert.equal(cleanVersion({ key: "a", headline: "", cta: "Go", points: ["x"] }), "Version A needs a headline.");
  assert.equal(cleanVersion({ key: "b", headline: "Get paid faster", cta: "", points: ["x"] }), "Version B needs button text.");
  assert.equal(cleanVersion({ key: "a", headline: "Get paid faster", cta: "Go", points: [" ", ""] }), "Version A needs at least one point.");
  const clean = cleanVersion({ key: "a", headline: "  Get   paid faster ", cta: "Book a call", points: ["One", "Two", "Three", "Four", "Five"], subhead: "x".repeat(500) });
  assert.ok(typeof clean === "object");
  assert.equal(clean.headline, "Get paid faster");
  assert.equal(clean.points.length, 4);
  assert.equal(clean.subhead.length, 240);
});

test("pages: visitors keep their version; a picked winner goes to everyone", () => {
  const two = [{ key: "a" as const }, { key: "b" as const }];
  assert.equal(chooseVersion(two, null, undefined, 0.2), "a");
  assert.equal(chooseVersion(two, null, undefined, 0.7), "b");
  assert.equal(chooseVersion(two, null, "b", 0.1), "b");
  assert.equal(chooseVersion(two, null, "z", 0.9), "b");
  assert.equal(chooseVersion(two, "a", "b", 0.9), "a");
  assert.equal(chooseVersion([{ key: "a" }], null, "b", 0.9), "a");
});

test("pages: only ad parameters are kept with a lead", () => {
  const source = cleanSource({ utm_source: "meta", utm_campaign: ["spring", "x"], fbclid: "abc", email: "person@example.com", utm_term: "  " });
  assert.deepEqual(source, { utm_source: "meta", utm_campaign: "spring", fbclid: "abc" });
  assert.equal(sourceLabel(source), "Meta ad");
  assert.equal(sourceLabel({ utm_source: "newsletter", utm_campaign: "may" }), "newsletter · may");
  assert.equal(sourceLabel({}), "Direct");
});

test("pages: the A/B verdict waits for enough data, then only calls clear wins", () => {
  assert.ok(Math.abs(normalCdf(1.959964) - 0.975) < 1e-6);
  assert.ok(Math.abs(normalCdf(-1) - 0.158655) < 1e-5);

  assert.equal(compareVersions({ views: 10, leads: 1 }, null).state, "single");
  const early = compareVersions({ views: 30, leads: 2 }, { views: 60, leads: 3 });
  assert.equal(early.state, "early");
  assert.match(early.message, /20 more visitors on each version and 5 more leads/);

  // 4% against 8% on 1,000 visitors each: a clear win for B.
  const clear = compareVersions({ views: 1000, leads: 40 }, { views: 1000, leads: 80 });
  assert.equal(clear.state, "winner");
  assert.equal(clear.leader, "b");
  assert.ok(clear.confidence! > 0.99 && Math.abs(clear.lift! - 1) < 1e-9);

  // 4% against 5% on 200 each: could be chance, and says how many more visitors would settle it.
  const unclear = compareVersions({ views: 200, leads: 8 }, { views: 200, leads: 10 });
  assert.equal(unclear.state, "even");
  assert.equal(unclear.leader, "b");
  assert.match(unclear.message, /could still be chance\. About [\d,]+ more visitors/);

  const tie = compareVersions({ views: 100, leads: 5 }, { views: 100, leads: 5 });
  assert.equal(tie.state, "even");
  assert.equal(tie.leader, null);
});
