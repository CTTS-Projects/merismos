import assert from "node:assert/strict";
import test from "node:test";
import { parseSuggestions, suggestPrompt } from "./competitor-suggest.ts";

test("competitors: filters shape the search request", () => {
  const prompt = suggestPrompt("Example Co", "example.com", "Invoicing for agencies.", { where: "Nigeria", size: "similar", kind: "indirect" });
  assert.match(prompt, /indirect competitors/);
  assert.match(prompt, /Only companies that sell in Nigeria\./);
  assert.match(prompt, /about the same size/);
  const open = suggestPrompt("Example Co", "example.com", "");
  assert.match(open, /both direct .* and indirect/);
  assert.doesNotMatch(open, /Only companies that sell in/);
});

test("competitors: suggestions come back named, with a reason, without our own site or repeats", () => {
  const text = [
    "Here's what I found.",
    "COMPETITOR: https://www.rivalone.com/pricing | Rival One | direct | Invoicing for the same small agencies",
    "COMPETITOR: rivaltwo.io | Rival Two | Indirect | An accounting tool whose reminders do part of the job",
    "COMPETITOR: example.com | Example Co | direct | That's us",
    "COMPETITOR: rivalone.com | Rival One again | direct | duplicate",
    "COMPETITOR: not a domain | Nope | direct | bad",
  ].join("\n");
  assert.deepEqual(parseSuggestions(text, "www.example.com"), [
    { domain: "rivalone.com", name: "Rival One", kind: "direct", why: "Invoicing for the same small agencies" },
    { domain: "rivaltwo.io", name: "Rival Two", kind: "indirect", why: "An accounting tool whose reminders do part of the job" },
  ]);
});

test("competitors: an older DOMAINS line still works", () => {
  assert.deepEqual(
    parseSuggestions("DOMAINS: rivalone.com, https://rivaltwo.io/", "example.com").map((item) => item.domain),
    ["rivalone.com", "rivaltwo.io"],
  );
});
