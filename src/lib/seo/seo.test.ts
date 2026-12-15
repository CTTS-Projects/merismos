import assert from "node:assert/strict";
import { test } from "node:test";
import { siteFor, bodyHtml, cleanBaseUrl, cleanContent, csvCell, exportCsv, faqSchema, fillPattern, gatePage, gateRows, pageText, parseTable, readRows, similarity, sitemapXml, slugify, summariseWatch, watchRange, watchState, wordCount, type SeoContent, type SeoRow } from "./rules.ts";

const PATTERN = "Invoice reminders for {industry}";
const TABLE = `industry,avg days late,common tool,busy month,typical invoice
Architects,34,Xero,March,"£4,200"
Dentists,21,QuickBooks,January,£900
Photographers,45,FreeAgent,June,£1500`;

test("parseTable reads commas with quotes, tabs, semicolons and Windows line ends", () => {
  assert.deepEqual(parseTable('a,b\r\n"x, y","say ""hi"""\r\n'), [["a", "b"], ["x, y", 'say "hi"']]);
  assert.deepEqual(parseTable("a\tb\n1\t2\n\n"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseTable("a;b\n1,5;2"), [["a", "b"], ["1,5", "2"]]);
  assert.deepEqual(parseTable('a,b\n"line one\nline two",2'), [["a", "b"], ["line one\nline two", "2"]]);
});

test("readRows checks the pattern against the columns", () => {
  const read = readRows(TABLE, PATTERN);
  assert.ok(!("error" in read));
  assert.equal(read.rows.length, 3);
  assert.equal(read.rows[0].key, "Invoice reminders for Architects");
  assert.equal(read.rows[0].values["typical invoice"], "£4,200");
  assert.match((readRows(TABLE, "Invoice reminders") as { error: string }).error, /curly brackets/);
  assert.match((readRows(TABLE, "For {sector}") as { error: string }).error, /no column called “sector”/);
  assert.match((readRows("industry\n", PATTERN) as { error: string }).error, /header row/);
  assert.match((readRows("industry,Industry\nx,y", PATTERN) as { error: string }).error, /same name/);
  assert.match((readRows(["industry", ...Array.from({ length: 101 }, (_, i) => `r${i}`)].join("\n"), PATTERN) as { error: string }).error, /100 rows/);
});

test("fillPattern and slugify", () => {
  assert.deepEqual(fillPattern("{City} plumbers", { city: "São Paulo" }), { title: "São Paulo plumbers", missing: [] });
  assert.deepEqual(fillPattern("{city} plumbers", { city: " " }).missing, ["city"]);
  assert.equal(slugify("São Paulo plumbers & heating!"), "sao-paulo-plumbers-and-heating");
});

test("gateRows needs details of its own, unique to the row, and a unique address", () => {
  const read = readRows(`${TABLE}
Architects,30,Xero,May,£100
Vets,,,,
Builders,34,Xero,March,"£4,200"`, PATTERN);
  assert.ok(!("error" in read));
  const verdicts = gateRows(read.rows, PATTERN);
  assert.deepEqual(verdicts.map((verdict) => verdict.ok), [true, true, true, false, false, false]);
  assert.match(verdicts[3].reasons[0], /Same page address as “Invoice reminders for Architects”/);
  assert.match(verdicts[4].reasons[0], /Only 0 details/);
  assert.match(verdicts[5].reasons[0], /almost the same as “Invoice reminders for Architects”/);
  assert.equal(verdicts[0].slug, "invoice-reminders-for-architects");
});

const row: SeoRow = { key: "Invoice reminders for Architects", values: { industry: "Architects", "avg days late": "34", "common tool": "Xero", "busy month": "March" } };
const longBody = (topic: string) => Array.from({ length: 40 }, (_, i) => `${topic} sentence number ${i} explains a different point about getting paid.`).join(" ");
const content = (topic: string, extra = ""): SeoContent =>
  cleanContent({
    title: `Invoice reminders for ${topic}`,
    meta: "Short meta",
    h1: `Get paid faster: ${topic}`,
    intro: `${topic} invoices run 34 days late on average. ${extra}`,
    sections: [{ heading: "Why it happens", body: longBody(topic) }, { heading: "What to do", body: `Most use Xero. ${longBody(`${topic} plan`)}` }],
    faq: [{ q: "How late?", a: "34 days." }],
    cta: "Book a call",
    facts: [],
  }) as SeoContent;

test("cleanContent needs a title, intro and two sections", () => {
  assert.ok(content("Architects"));
  assert.equal(cleanContent({ title: "x", h1: "y", intro: "z", sections: [{ heading: "a", body: "b" }] }), null);
});

test("gatePage blocks short pages, pages without the row's details, and near-copies", () => {
  const page = content("Architects");
  assert.ok(wordCount(pageText(page)) > 300);
  assert.equal(gatePage(page, row, PATTERN, []), null);
  const short = { ...page, sections: page.sections.map((section) => ({ ...section, body: "Short." })) };
  assert.match(gatePage(short, row, PATTERN, []) ?? "", /Too short/);
  const generic = cleanContent({ ...page, intro: "Late invoices are annoying.", sections: [{ heading: "a", body: longBody("generic") }, { heading: "b", body: longBody("other") }] }) as SeoContent;
  assert.match(gatePage(generic, row, PATTERN, []) ?? "", /own details/);
  assert.match(gatePage(page, row, PATTERN, [{ title: "Copy", text: pageText(content("Architects", "Slightly different.")) }]) ?? "", /Too close to “Copy”/);
  assert.ok(similarity(pageText(content("Architects")), pageText(content("Dentists"))) < 0.5);
});

test("HTML, FAQ markup and the CSV are safe", () => {
  const page = { ...content("Architects"), intro: "Use <script> & more" };
  assert.match(bodyHtml(page), /<p>Use &lt;script&gt; &amp; more<\/p>/);
  assert.ok(!faqSchema({ ...page, faq: [{ q: "</script><b>", a: "x" }] }).includes("</script><b>"));
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell('a "b", c'), '"a ""b"", c"');
  const csv = exportCsv([{ slug: "a-b", content: page }], "https://example.com/for/");
  assert.ok(csv.startsWith("﻿slug,url,title"));
  assert.ok(csv.includes("https://example.com/for/a-b"));
});

test("base addresses and sitemaps", () => {
  assert.equal(cleanBaseUrl("https://www.example.com/for"), "https://www.example.com/for/");
  assert.equal(cleanBaseUrl("https://example.com"), "https://example.com/");
  assert.equal(cleanBaseUrl("http://example.com/for/"), null);
  assert.equal(cleanBaseUrl("https://example.com/?a=1"), null);
  assert.equal(cleanBaseUrl("not a url"), null);
  assert.match(sitemapXml(["https://example.com/a?x=1&y=2"], "2026-12-15"), /<loc>https:\/\/example.com\/a\?x=1&amp;y=2<\/loc><lastmod>2026-12-15<\/lastmod>/);
});

test("summariseWatch matches Search Console rows to pages, whatever the www or trailing slash", () => {
  const rows = [
    { keys: ["https://example.com/for/a/", "2026-11-03"], clicks: 1, impressions: 10, position: 8 },
    { keys: ["https://www.example.com/for/a", "2026-11-05"], clicks: 0, impressions: 30, position: 12 },
    { keys: ["https://example.com/for/zzz", "2026-11-05"], clicks: 5, impressions: 50, position: 3 },
    { keys: ["https://example.com/for/b", "2026-11-04"], clicks: 0, impressions: 0, position: 0 },
  ];
  const watch = summariseWatch(rows, "https://www.example.com/for/", ["a", "b"]);
  assert.deepEqual(watch.a, { impressions: 40, clicks: 1, position: 11, firstSeen: "2026-11-03", lastSeen: "2026-11-05" });
  assert.equal(watch.b, undefined);
});

test("watchState and the query range", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(watchState({ firstSeen: null, lastSeen: null }, null, now), "unpublished");
  assert.equal(watchState({ firstSeen: null, lastSeen: null }, "2026-12-10T00:00:00Z", now), "waiting");
  assert.equal(watchState({ firstSeen: null, lastSeen: null }, "2026-11-20T00:00:00Z", now), "not-showing");
  assert.equal(watchState({ firstSeen: "2026-11-25", lastSeen: "2026-12-12" }, "2026-11-20T00:00:00Z", now), "showing");
  assert.equal(watchState({ firstSeen: "2026-11-25", lastSeen: "2026-11-30" }, "2026-11-20T00:00:00Z", now), "dropped");
  assert.deepEqual(watchRange("2026-12-01T10:00:00Z", now), { startDate: "2026-11-30", endDate: "2026-12-15" });
  assert.equal(watchRange("2026-01-01T00:00:00Z", now).startDate, "2026-10-06");
});

test("siteFor picks the Search Console property that covers the pages", () => {
  const sites = [
    { id: "sc-domain:example.com", active: true },
    { id: "https://www.example.com/", active: true },
    { id: "https://www.example.com/blog/", active: true },
    { id: "https://other.com/", active: false },
  ];
  assert.equal(siteFor("https://www.example.com/for/", sites), "https://www.example.com/");
  assert.equal(siteFor("https://www.example.com/blog/x/", sites), "https://www.example.com/blog/");
  assert.equal(siteFor("https://shop.example.com/for/", sites), "sc-domain:example.com");
  assert.equal(siteFor("https://other.com/for/", sites), null);
  assert.equal(siteFor("nope", sites), null);
});
