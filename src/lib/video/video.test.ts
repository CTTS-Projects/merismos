import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanColour, cleanScript, contrastRatio, cutWords, fitText, frameAt, pickRecordingType, speechSeconds, timeline, VIDEO_LIMITS, videoFileName, visibility, wrapLines } from "./rules.ts";

const scenes = [
  { text: "One", seconds: 2 },
  { text: "Two", seconds: 3 },
  { text: "Three", seconds: 2 },
];

test("cleanScript keeps 3 to 6 scenes with words, clamps timing and cuts long text at a word", () => {
  const clean = cleanScript({ angle: " Fast ", scenes: [{ text: "  a  b ", seconds: 0.2 }, { text: "", seconds: 3 }, { text: "c", seconds: 99 }, { text: "d" }, ...Array(6).fill({ text: "more", seconds: 2 })], voiceover: "Hi.", cta: "Book a call", facts: ["x", 4] }, "v1");
  assert.ok(typeof clean !== "string");
  assert.equal(clean.scenes.length, VIDEO_LIMITS.maxScenes);
  assert.deepEqual(clean.scenes.slice(0, 3), [{ text: "a b", seconds: 1.5 }, { text: "c", seconds: 5 }, { text: "d", seconds: 2.5 }]);
  assert.equal(clean.angle, "Fast");
  assert.deepEqual(clean.facts, ["x"]);
  assert.equal(typeof cleanScript({ scenes: [{ text: "a" }, { text: "b" }], cta: "Go" }, "v1"), "string");
  assert.equal(typeof cleanScript({ scenes: scenes, cta: " " }, "v1"), "string");
  assert.equal(cutWords("Get paid on time without chasing", 20), "Get paid on time");
  const long = cleanScript({ scenes, cta: "Go", voiceover: "First sentence here. ".repeat(60) }, "v2");
  assert.ok(typeof long !== "string" && long.voiceover.length <= VIDEO_LIMITS.voiceover && long.voiceover.endsWith("."));
});

test("timeline lays scenes end to end, then the closing card", () => {
  const line = timeline(scenes);
  assert.deepEqual(line.scenes.map((scene) => [scene.start, scene.end]), [[0, 2], [2, 5], [5, 7]]);
  assert.equal(line.endStart, 7);
  assert.equal(line.total, 7 + VIDEO_LIMITS.endSeconds);
});

test("timeline stretches scenes for a longer voiceover, within the limit", () => {
  const line = timeline(scenes, 14);
  assert.ok(Math.abs(line.endStart - 14.4) < 0.01);
  assert.ok(Math.abs(line.scenes[1].end - line.scenes[1].start - 3 * (14.4 / 7)) < 0.01);
  assert.equal(timeline(scenes, 3).endStart, 7);
  assert.equal(timeline(scenes, 500).total, VIDEO_LIMITS.maxTotal);
});

test("frameAt finds the scene or the closing card", () => {
  const line = timeline(scenes);
  assert.deepEqual(frameAt(line, 0), { kind: "scene", index: 0, text: "One", local: 0, length: 2 });
  assert.equal((frameAt(line, 2.5) as { index: number }).index, 1);
  assert.equal(frameAt(line, 7.1).kind, "end");
  assert.equal(frameAt(line, 100).local, VIDEO_LIMITS.endSeconds);
  assert.equal(frameAt(line, -1).kind, "scene");
});

test("visibility fades in and out", () => {
  assert.equal(visibility(0, 2), 0);
  assert.equal(visibility(1, 2), 1);
  assert.equal(visibility(2, 2), 0);
  assert.ok(visibility(0.1, 2) > 0 && visibility(0.1, 2) < 1);
});

test("wrapLines and fitText pick the biggest size that fits", () => {
  const measure = (line: string) => line.length * 10;
  assert.deepEqual(wrapLines("one two three four", 90, measure), ["one two", "three", "four"]);
  assert.deepEqual(wrapLines("extraordinarily", 50, measure), ["extraordinarily"]);
  const fit = fitText("Get paid on time", { width: 600, height: 400 }, (line, size) => line.length * size * 0.5, [200, 100, 50]);
  assert.equal(fit.size, 100);
  assert.deepEqual(fit.lines, ["Get paid on", "time"]);
  assert.equal(fitText("a".repeat(500), { width: 100, height: 50 }, (line, size) => line.length * size, [40, 20]).size, 20);
});

test("speechSeconds is about 150 words a minute", () => {
  assert.equal(speechSeconds(Array(50).fill("word").join(" ")), 20);
  assert.equal(speechSeconds("  "), 0);
});

test("pickRecordingType prefers MP4, then WebM, else none", () => {
  assert.equal(pickRecordingType((mime) => mime.startsWith("video/webm"))?.ext, "webm");
  assert.equal(pickRecordingType(() => true)?.ext, "mp4");
  assert.equal(pickRecordingType(() => false), null);
});

test("file names, colours and contrast", () => {
  assert.equal(videoFileName("Sample Co", "Get paid on time!", "9:16", "mp4"), "sample-co-get-paid-on-time-9x16.mp4");
  assert.equal(cleanColour("#ABCDEF", "#000000"), "#abcdef");
  assert.equal(cleanColour("red", "#000000"), "#000000");
  assert.equal(contrastRatio("#000000", "#ffffff"), 21);
  assert.ok(contrastRatio("#1b1512", "#ffffff") > 4.5);
  assert.ok(contrastRatio("#777777", "#888888") < 4.5);
});
