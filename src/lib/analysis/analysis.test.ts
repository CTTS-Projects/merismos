import assert from "node:assert/strict";
import test from "node:test";
import { selectPages } from "./page-select.ts";
import { findQuote, htmlToText, isPathAllowed, parseRobots } from "./text.ts";
import { isPublicAddress, normalizeWebsiteUrl } from "./url-safety.ts";

test("normalizes plain domains to https and rejects unsafe addresses", () => {
  assert.equal(normalizeWebsiteUrl("acme.com")?.toString(), "https://acme.com/");
  assert.equal(normalizeWebsiteUrl("http://www.acme.com/about#team")?.toString(), "http://www.acme.com/about");
  assert.equal(normalizeWebsiteUrl("localhost"), null);
  assert.equal(normalizeWebsiteUrl("http://127.0.0.1"), null);
  assert.equal(normalizeWebsiteUrl("https://user:pass@acme.com"), null);
  assert.equal(normalizeWebsiteUrl("https://acme.com:8080"), null);
  assert.equal(normalizeWebsiteUrl("ftp://acme.com"), null);
  assert.equal(normalizeWebsiteUrl("printer.local"), null);
});

test("only public IP addresses pass", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.20.1.1", "192.168.1.1", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"]) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ["8.8.8.8", "104.18.2.3", "2606:4700::1111"]) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
});

test("selects home first, then the most descriptive pages", () => {
  const home = new URL("https://acme.com/");
  const picked = selectPages(home, [
    "/blog/how-we-grew",
    "https://www.acme.com/pricing",
    "/customers",
    "/privacy",
    "https://other.com/pricing",
    "/about",
    "/fr/tarifs",
    "/product/",
    "/careers/engineer",
    "/pricing#faq",
  ], 4);
  assert.deepEqual(picked, ["https://acme.com/", "https://www.acme.com/pricing", "https://acme.com/customers", "https://acme.com/product/"]);
});

test("verifies quotes regardless of punctuation and case, and rejects invented ones", () => {
  const pages = [
    { url: "https://acme.com/", text: "Acme helps **finance teams** close the books 3× faster.\nTrusted by 400+ companies." },
    { url: "https://acme.com/customers", text: "“We cut month-end close from 10 days to 4,” says the CFO of Northwind." },
  ];
  assert.deepEqual(findQuote("helps finance teams close the books 3× faster", pages, "https://acme.com/"), { verified: true, url: "https://acme.com/" });
  assert.deepEqual(findQuote("We cut month end close from 10 days to 4", pages, "https://acme.com/"), { verified: true, url: "https://acme.com/customers" });
  assert.equal(findQuote("Trusted by 4,000 companies worldwide", pages).verified, false);
  assert.equal(findQuote("Acme", pages).verified, false);
});

test("strips scripts and navigation from HTML", () => {
  const text = htmlToText("<html><head><script>var x=1</script></head><body><nav>Menu</nav><h1>Fast&nbsp;payroll</h1><p>For <b>small</b> teams &amp; agencies</p></body></html>");
  assert.equal(text, "Fast payroll\nFor small teams & agencies");
  const withBanner = htmlToText('<div class="cookie-banner"><p>We use cookies</p></div><p>Real copy here</p>');
  assert.equal(withBanner, "Real copy here");
});

test("honours robots.txt for all crawlers", () => {
  const rules = parseRobots("User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private\nAllow: /private/press\nDisallow: /*.pdf$\n");
  assert.equal(isPathAllowed("/pricing", rules), true);
  assert.equal(isPathAllowed("/private/data", rules), false);
  assert.equal(isPathAllowed("/private/press", rules), true);
  assert.equal(isPathAllowed("/files/deck.pdf", rules), false);
});

test("answers stand in for a website: each one is quotable and checked like a page", async () => {
  const { ANSWERS_SOURCE, ANSWER_QUESTIONS, answersToText, emptyAnswers, isAnswersSource } = await import("./answers.ts");
  const answers = { ...emptyAnswers(), name: "Ada’s Kitchen", offer: "Lunch boxes delivered to offices every weekday.", customers: "Office managers at firms with 20 to 100 staff." };
  const text = answersToText(answers);
  // Only answered questions appear, each under its question.
  assert.match(text, /^Business name\nAda’s Kitchen\n\nWhat do you sell\?\nLunch boxes/);
  assert.doesNotMatch(text, /What do you charge/);
  const page = [{ url: ANSWERS_SOURCE, text }];
  assert.equal(findQuote("lunch boxes delivered to offices every weekday", page, ANSWERS_SOURCE).verified, true);
  assert.equal(findQuote("Over 500 offices trust us every single day", page, ANSWERS_SOURCE).verified, false);
  assert.equal(isAnswersSource(ANSWERS_SOURCE), true);
  assert.equal(isAnswersSource("https://acme.com/"), false);
  // The four things a profile can't do without are required.
  assert.deepEqual(ANSWER_QUESTIONS.filter((question) => question.required).map((question) => question.key), ["name", "offer", "customers", "problem"]);
});
