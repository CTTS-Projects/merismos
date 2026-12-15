import assert from "node:assert/strict";
import { test } from "node:test";
import { businessNameProblem, chooseBusiness, initials } from "./business.ts";

const first = { id: "a", name: "CheckTag" };
const second = { id: "b", name: "Second shop" };

test("the business picked last is used, if it's still theirs", () => {
  assert.equal(chooseBusiness([first, second], "b"), second);
  assert.equal(chooseBusiness([first, second], undefined), first);
  // A business they no longer belong to (or someone else's id) falls back to their first.
  assert.equal(chooseBusiness([first, second], "someone-elses"), first);
  assert.equal(chooseBusiness([], "b"), null);
});

test("new business names", () => {
  assert.equal(businessNameProblem("  "), "Type the business's name.");
  assert.equal(businessNameProblem("A"), "Type the business's name.");
  assert.equal(businessNameProblem("Ade's Bakery"), null);
  assert.equal(businessNameProblem("x".repeat(81)), "Keep the name under 80 characters.");
});

test("initials", () => {
  assert.equal(initials("Second shop"), "SS");
  assert.equal(initials("checktag"), "CH");
  assert.equal(initials("owner@example.com"), "OW");
});
