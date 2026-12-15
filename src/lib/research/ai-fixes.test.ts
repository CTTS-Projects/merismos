import assert from "node:assert/strict";
import { test } from "node:test";
import { choosePages, citedFacts, MAX_FIX_PAGES, schemaMarkup } from "./ai-fixes-rules.ts";
import { sampleAiFixes } from "./samples.ts";

const long = "Words about the business. ".repeat(20);

test("ai fixes: pages are real, unique, long enough, home page first, at most ten", () => {
  const pages = [
    { url: "https://shop.example/pricing", title: "Pricing", text: long },
    { url: "answers:owner", title: "Owner answers", text: long },
    { url: "https://shop.example/pricing/", title: "Pricing again", text: long },
    { url: "https://shop.example/tiny", title: "Tiny", text: "Too short." },
    { url: "https://www.shop.example/", title: "Home", text: long },
  ];
  const chosen = choosePages(pages, "shop.example");
  assert.deepEqual(chosen.map((page) => page.title), ["Home", "Pricing"]);
  const many = Array.from({ length: 15 }, (_, index) => ({ url: `https://shop.example/p${index}`, title: `P${index}`, text: long }));
  assert.equal(choosePages(many, "shop.example").length, MAX_FIX_PAGES);
});

test("ai fixes: only facts that exist are kept, once each", () => {
  const facts = [{ statement: "Ships in 2 days.", url: null }, { statement: "Made in Leeds.", url: null }];
  assert.deepEqual(citedFacts([2, 2, 0, 3, 1.5, 1], facts), ["Made in Leeds.", "Ships in 2 days."]);
  assert.deepEqual(citedFacts([], facts), []);
});

test("ai fixes: schema markup is valid JSON-LD and can't close its own script tag", () => {
  const markup = schemaMarkup({
    company: "Shop",
    domain: "https://shop.example/",
    description: "We sell </script><script>alert(1)</script> things.",
    faq: [{ question: "Do you ship abroad?", answer: "Yes, to 20 countries.", facts: ["Ships to 20 countries."] }],
  });
  assert.equal((markup.match(/<\/script>/g) ?? []).length, 2);
  const blocks = [...markup.matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)].map((match) => JSON.parse(match[1]));
  assert.equal(blocks[0]["@type"], "Organization");
  assert.equal(blocks[0].url, "https://shop.example/");
  assert.ok(String(blocks[0].description).includes("</script>"));
  assert.equal(blocks[1]["@type"], "FAQPage");
  assert.equal(blocks[1].mainEntity[0].acceptedAnswer.text, "Yes, to 20 countries.");
  // No backed answers: no FAQPage.
  assert.equal((schemaMarkup({ company: "Shop", domain: "", description: null, faq: [] }).match(/<script/g) ?? []).length, 1);
});

test("ai fixes: the example has unbacked pages flagged and markup that matches its FAQ", () => {
  const sample = sampleAiFixes();
  assert.ok(sample.pages.some((page) => !page.backed && page.facts.length === 0));
  assert.ok(sample.pages.filter((page) => page.backed).every((page) => page.facts.length > 0));
  for (const item of sample.faq) assert.ok(sample.schema.includes(item.answer));
});
