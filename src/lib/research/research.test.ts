import assert from "node:assert/strict";
import { test } from "node:test";
import { filterSavedCustomerEvidence, finalizeCustomers } from "./customer-evidence.ts";
import { buildEvidence, csvToItems, parseCsv, textToItems } from "./evidence.ts";
import { minimumDetectableLift, normalQuantile, planAbTest, planGeoHoldout, sampleSizePerVariant } from "./planner.ts";
import { assessTracking, detectTags } from "./tracking-detect.ts";
import { citesDomain, mentionedBrands, scoreAnswer, summarise } from "./visibility-score.ts";

test("customer research drops made-up quotes, phrases and the hooks they support", () => {
  const exact = "Setup took ten minutes and the instructions were clear.";
  const invented = "Merismos doubled all our sales in a day.";
  const { items, total, sources } = buildEvidence([{ name: "reviews.csv", text: `Review\n"${exact}"\n"The report arrived twice and was hard to read."` }]);
  assert.equal(items.length, 2);
  const [first, second] = items;
  const quote = { itemId: first.id, quote: exact };
  const fabricated = { itemId: first.id, quote: invented };
  const result = finalizeCustomers({
    complaints: [{ title: "Invented theme", summary: "Nothing to cite", itemIds: ["missing"], quotes: [fabricated] }],
    reasonsToBuy: [{ title: "Fast setup", summary: "Clear instructions", itemIds: [first.id, first.id, "missing"], quotes: [fabricated, { itemId: second.id, quote: exact }, { ...quote, quote: exact.toLowerCase() }, quote] }],
    phrases: ["instructions were clear", "doubled all our sales", "struction", ""],
    hooks: [{ ...fabricated, text: "Double your sales", theme: "Invented" }, { ...quote, text: "Get started with clear instructions", theme: "Fast setup" }],
  }, items, total, sources);
  assert.deepEqual(result.complaints, []);
  assert.equal(result.reasonsToBuy[0].mentions, 1);
  assert.deepEqual(result.reasonsToBuy[0].quotes.map((item) => item.quote), [exact]);
  assert.deepEqual(result.phrases, ["instructions were clear"]);
  assert.deepEqual(result.hooks.map((hook) => hook.text), ["Get started with clear instructions"]);

  const goodQuote = result.reasonsToBuy[0].quotes[0];
  const badQuote = { ...goodQuote, quote: invented, verified: false };
  const older = filterSavedCustomerEvidence({
    ...result, mode: "live", saved: null, createdAt: "2026-12-28T00:00:00Z",
    reasonsToBuy: [{ ...result.reasonsToBuy[0], quotes: [badQuote, goodQuote] }],
    hooks: [...result.hooks, { text: "Double your sales", theme: "Invented", quote: badQuote }],
  });
  assert.deepEqual(older.reasonsToBuy[0].quotes, [goodQuote]);
  assert.deepEqual(older.hooks, result.hooks);
});

test("planner: normal quantile and two-proportion sample size match standard tables", () => {
  assert.ok(Math.abs(normalQuantile(0.975) - 1.959964) < 1e-5);
  assert.ok(Math.abs(normalQuantile(0.8) - 0.841621) < 1e-5);
  // 5% → 6% (a 20% lift) at 95% / 80% needs about 8,158 per variant.
  const n = sampleSizePerVariant(0.05, 0.2);
  assert.ok(n > 8_100 && n < 8_200, `got ${n}`);
  assert.equal(sampleSizePerVariant(0.5, 1.2), Number.POSITIVE_INFINITY);
});

test("planner: verdicts, duration and the minimum detectable lift", () => {
  const quick = planAbTest({ baselineRate: 0.05, relativeLift: 0.2, dailyTraffic: 2_000 });
  assert.equal(quick.verdict, "ready");
  assert.equal(quick.days, Math.ceil(quick.total / 2_000));
  const slow = planAbTest({ baselineRate: 0.02, relativeLift: 0.1, dailyTraffic: 200 });
  assert.equal(slow.verdict, "too-small");
  const lift = minimumDetectableLift(0.05, 2_000, 14);
  assert.ok(lift !== null && lift > 0.1 && lift < 0.25, `got ${lift}`);
  assert.ok(sampleSizePerVariant(0.05, lift!) <= (2_000 * 14) / 2);
});

test("planner: geo holdouts say plainly when volume is too low", () => {
  assert.equal(planGeoHoldout({ weeklyConversions: 20, holdoutShare: 0.2, weeks: 4 }).verdict, "too-small");
  assert.equal(planGeoHoldout({ weeklyConversions: 5_000, holdoutShare: 0.2, weeks: 8, weeklyVariation: 0.05 }).verdict, "ready");
});

test("tracking: finds tags, IDs, duplicates, consent and server-side tagging", () => {
  const html = `
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ"></script>
    <script>gtag('config', 'G-ABC123XYZ'); gtag('config', 'AW-123456789');</script>
    <script>!function(f,b,e,v,n,t,s){}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', '1234567890123'); fbq('init', '1234567890123'); fbq('track', 'PageView');</script>
    <script src="https://snap.licdn.com/li.lms-analytics/insight.min.js"></script><script>_linkedin_partner_id = "987654";</script>
    <script src="https://analytics.tiktok.com/i18n/pixel/events.js"></script><script>ttq.load('CABCDEF1234567890');</script>
    <script src="https://static.ads-twitter.com/uwt.js"></script><script>twq('config','o1abc');</script>`;
  const detection = detectTags([{ url: "https://acme.com/", html }]);
  const ids = Object.fromEntries(detection.tags.map((tag) => [tag.id, tag.ids]));
  assert.deepEqual(ids.ga4, ["G-ABC123XYZ"]);
  assert.deepEqual(ids["google-ads"], ["AW-123456789"]);
  assert.deepEqual(ids.meta, ["1234567890123"]);
  assert.deepEqual(ids.linkedin, ["987654"]);
  assert.deepEqual(ids.tiktok, ["CABCDEF1234567890"]);
  assert.deepEqual(ids.x, ["o1abc"]);
  assert.equal(detection.duplicates.length, 1);
  const { issues, checks } = assessTracking(detection);
  assert.equal(issues[0].severity, "high");
  assert.match(issues[0].title, /Meta Pixel loads 2 times/);
  assert.ok(issues.some((issue) => /consent/i.test(issue.title)));
  assert.equal(checks.find((check) => check.label.startsWith("Backup tracking"))?.ok, false);

  const firstParty = detectTags([{ url: "https://www.acme.com/", html: `<script src="https://sst.acme.com/gtm.js?id=GTM-ABCD12"></script><script>gtag('consent','default',{})</script>` }]);
  assert.equal(firstParty.serverSide, true);
  assert.ok(firstParty.tags.some((tag) => tag.id === "consent-mode"));
  assert.ok(assessTracking(detectTags([{ url: "https://x.com/", html: "<p>hello</p>" }])).issues.some((issue) => issue.title === "No analytics found"));
});

test("evidence: parses quoted CSV, joins G2-style columns and keeps ratings", () => {
  const csv = `Reviewer,Rating,"What do you like best?","What do you dislike?"\nAna,5,"It saves us hours, honestly","Setup ""took"" a while"\nBen,4,"Reminders go out on time without anyone remembering",""\n`;
  const rows = parseCsv(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][3], 'Setup "took" a while');
  const items = csvToItems(rows, "g2.csv");
  assert.equal(items.length, 2);
  assert.match(items[0].text, /What do you like best\?: It saves us hours, honestly\nWhat do you dislike\?: Setup "took" a while/);
  assert.equal(items[0].rating, 5);
  assert.ok(!items[0].text.includes("Ana"));

  const notes = textToItems("First call: the team hates month-end reporting.\n\n---\n\nSecond call: they want reminders that just happen.", "calls.txt");
  assert.equal(notes.length, 2);
  const built = buildEvidence([{ name: "g2.csv", text: csv }, { name: "calls.txt", text: "We chase invoices every Friday afternoon.\n\nOur clients pay late and nobody owns it." }]);
  assert.deepEqual(built.items.map((item) => item.id), ["E1", "E2", "E3", "E4"]);
  assert.deepEqual(built.sources, [{ name: "g2.csv", items: 2 }, { name: "calls.txt", items: 2 }]);
});

test("visibility: brand mentions, citations, gaps and rates", () => {
  const competitors = [{ name: "Rival One" }, { name: "Notion" }];
  assert.deepEqual(mentionedBrands("Try Rival One or acme.io for this.", [{ name: "Acme", domain: "acme.io" }, ...competitors]), ["Acme", "Rival One"]);
  assert.deepEqual(mentionedBrands("notional value", [{ name: "Notion" }]), []);
  assert.ok(citesDomain([{ url: "https://blog.acme.io/post", title: "" }], "acme.io"));
  assert.ok(!citesDomain([{ url: "https://notacme.io/", title: "" }], "acme.io"));

  const you = { name: "Acme", domain: "acme.io" };
  const answers = [
    scoreAnswer({ question: "q1", engine: "claude", answer: "Acme is good.", citations: [{ url: "https://acme.io/", title: "Acme" }] }, you, competitors),
    scoreAnswer({ question: "q2", engine: "claude", answer: "Use Rival One.", citations: [{ url: "https://rival.one/", title: "R" }, { url: "https://rival.one/", title: "R" }] }, you, competitors),
    scoreAnswer({ question: "q3", engine: "grok", answer: "", citations: [], error: "failed" }, you, competitors),
  ];
  assert.equal(answers[1].citations.length, 1);
  const summary = summarise(answers, you, competitors);
  assert.equal(summary.answers, 2);
  assert.equal(summary.mentionRate, 0.5);
  assert.equal(summary.citationRate, 0.5);
  assert.deepEqual(summary.gaps, [{ question: "q2", engine: "claude", competitors: ["Rival One"] }]);
  assert.equal(summary.topDomains.find((domain) => domain.domain === "acme.io")?.isYou, true);
});
