import assert from "node:assert/strict";
import test from "node:test";
import { byFit, latestMade, pickSource, sharedRun, tooClose } from "./like-rules.ts";
import type { LikeThisResult } from "./types.ts";

test("like this: worth-making posts come first and keep their place in the list", () => {
  const ordered = byFit([{ fit: "skip" as const }, { fit: "make" as const }, {}, { fit: "make" as const }]);
  assert.deepEqual(ordered.map((item) => item.index), [1, 3, 2, 0]);
});

test("like this: eight words in a row from theirs counts as copying", () => {
  const theirs = "Ten features every agency owner should know before they pick a tool";
  assert.equal(sharedRun(theirs, "Every agency owner should know before they pick a tool, so here's ours"), 10);
  assert.equal(tooClose(theirs, "Every agency owner should know before they pick a tool"), true);
  assert.equal(tooClose(theirs, "Three things to check before you choose software for your agency"), false);
});

test("like this: the post comes from the saved run by kind and place", () => {
  const run = {
    trends: [{ title: "Invoice threads", platform: "X", what: "People share late-payment messages.", whyItWorks: "Relatable.", link: null, borrow: "Share yours" }],
    competitorPosts: [{ competitor: "Rival", platform: "LinkedIn", what: "A feature carousel.", angle: "Feature tour", whyItWorks: "Looks thorough.", link: null }],
  };
  assert.equal(pickSource(run, "trend", 0)?.about, "Invoice threads. People share late-payment messages.");
  assert.equal(pickSource(run, "competitor", 0)?.by, "Rival");
  assert.equal(pickSource(run, "trend", 3), null);
});

test("like this: only the newest versions for the current Content run are shown", () => {
  const made = (contentRunId: string, index: number, createdAt: string) => ({ result: { mode: "live", createdAt, saved: null, contentRunId, source: { kind: "trend", index, title: "", platform: "" }, versions: [] } as LikeThisResult });
  const shown = latestMade([made("run-1", 0, "2026-12-16T10:00:00Z"), made("run-1", 0, "2026-12-16T11:00:00Z"), made("run-0", 1, "2026-12-16T12:00:00Z")], "run-1");
  assert.deepEqual(Object.keys(shown), ["trend:0"]);
  assert.equal(shown["trend:0"].createdAt, "2026-12-16T11:00:00Z");
  assert.deepEqual(latestMade([made("run-1", 0, "x")], null), {});
});
