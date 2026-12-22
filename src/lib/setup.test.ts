import assert from "node:assert/strict";
import { test } from "node:test";
import { laterList, NO_BUSINESS, setupActive, setupStepFor, startHref, stepAfter, stepBefore, withLater } from "./setup.ts";
import { EMPTY_PROGRESS, STEPS, type Progress } from "./steps.ts";

const ALL_DONE: Progress = { business: "done", customers: "done", competitors: "done", visibility: "done", tracking: "done", report: "done" };

test("setup shows until every step is done, or the business put it off", () => {
  assert.equal(setupActive(EMPTY_PROGRESS, [], "b1"), true);
  assert.equal(setupActive(EMPTY_PROGRESS, ["b1"], "b1"), false);
  assert.equal(setupActive(EMPTY_PROGRESS, ["b2"], "b1"), true);
  assert.equal(setupActive(ALL_DONE, [], "b1"), false);
  assert.equal(setupActive({ ...ALL_DONE, tracking: "skipped" }, [], "b1"), false);
  assert.equal(setupActive(EMPTY_PROGRESS, [NO_BUSINESS], null), false);
});

test("'finish later' is remembered per business, without repeats or junk", () => {
  assert.deepEqual(laterList(undefined), []);
  assert.deepEqual(laterList("a.b.<script>.c"), ["a", "b", "c"]);
  assert.equal(withLater("a.b", "a"), "b.a");
  assert.equal(withLater(undefined, "none"), "none");
  const many = Array.from({ length: 30 }, (_, index) => `id${index}`).join(".");
  assert.equal(laterList(withLater(many, "new")).length, 20);
  assert.equal(laterList(withLater(many, "new")).at(-1), "new");
});

test("setup pages are the six steps, with step 1 starting on the website reader", () => {
  assert.equal(setupStepFor("/onboarding")?.key, "business");
  assert.equal(setupStepFor("/customers")?.key, "customers");
  assert.equal(setupStepFor("/ads"), null);
  assert.equal(startHref(STEPS[0], EMPTY_PROGRESS), "/onboarding");
  assert.equal(startHref(STEPS[0], { ...EMPTY_PROGRESS, business: "started" }), "/knowledge");
});

test("back and next pass over a step that doesn't apply", () => {
  const noWebsite: Progress = { ...EMPTY_PROGRESS, tracking: "skipped" };
  const visibility = STEPS.find((step) => step.key === "visibility")!;
  const report = STEPS.find((step) => step.key === "report")!;
  assert.equal(stepAfter(visibility, noWebsite)?.key, "report");
  assert.equal(stepBefore(report, noWebsite)?.key, "visibility");
  assert.equal(stepBefore(STEPS[0], EMPTY_PROGRESS), null);
  assert.equal(stepAfter(report, EMPTY_PROGRESS), null);
});
