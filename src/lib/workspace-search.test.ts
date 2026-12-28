import assert from "node:assert/strict";
import { test } from "node:test";
import { SEARCH_PAGES, searchWorkspace, type SearchResult } from "./workspace-search.ts";

test("workspace search opens facts and matches tools by task or provider", () => {
  assert.equal(searchWorkspace(SEARCH_PAGES, "where do I find business facts?", 5)[0]?.href, "/knowledge#facts");
  assert.equal(searchWorkspace(SEARCH_PAGES, "connect Google", 5)[0]?.href, "/ads");
  assert.equal(searchWorkspace(SEARCH_PAGES, "A/B test", 5)[0]?.href, "/planner");
  assert.deepEqual(searchWorkspace(SEARCH_PAGES, "where do I", 5), []);
});

test("workspace search matches case and accents and limits the results", () => {
  const facts: SearchResult[] = [
    { title: "Café delivery on weekdays", href: "/knowledge#fact-first", description: "Approved" },
    { title: "Weekday deliveries reach cafés", href: "/knowledge#fact-second", description: "Approved" },
  ];
  assert.deepEqual(searchWorkspace(facts, "CAFE delivery", 1), [facts[0]]);
  assert.deepEqual(searchWorkspace(facts, "weekends", 5), []);
});
