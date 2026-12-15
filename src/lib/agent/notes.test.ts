import assert from "node:assert/strict";
import test from "node:test";
import { noticePayload } from "../delivery/format.ts";
import { contactProperties } from "../sales/hubspot.ts";
import { digestNotice, emptySummary, modeLabel, parseRules } from "./rules.ts";

const NOW = new Date("2026-12-15T08:00:00Z");

test("agent note for chat: only the sections with something in them, and a link to the agent", () => {
  const summary = { ...emptySummary("schedule", NOW), asked: ["Interested: a@b.com in “Test”. A draft answer is ready."], done: [], problems: ["HubSpot: no permission"] };
  const notice = digestNotice("CheckTag", summary, "https://merismos.io/");
  assert.equal(notice.title, "Merismos agent · CheckTag");
  assert.deepEqual(notice.sections.map((section) => section.title), ["Waiting for you", "Couldn't do"]);
  assert.equal(notice.link, "https://merismos.io/agent");

  const slack = noticePayload("slack", notice) as { text: string; blocks: { type: string; text?: { text: string } }[] };
  assert.equal(slack.text, notice.title);
  assert.ok(slack.blocks.some((block) => block.text?.text.includes("• Interested: a@b.com")));
  const chat = noticePayload("google_chat", notice) as { text: string };
  assert.ok(chat.text.includes("<https://merismos.io/agent|Open the agent>"));
  const teams = noticePayload("teams", notice) as { attachments: { content: { actions: { url: string }[] } }[] };
  assert.equal(teams.attachments[0].content.actions[0].url, "https://merismos.io/agent");
});

test("HubSpot contacts: only known fields, lowercased email, nothing cleared", () => {
  assert.deepEqual(contactProperties({ email: " Ada@Example.COM ", firstName: "Ada", lastName: "", company: "Example Ltd" }), { email: "ada@example.com", firstname: "Ada", company: "Example Ltd" });
});

test("new rules: saved settings from before they existed get the defaults, and the labels read plainly", () => {
  const rules = parseRules({ answer_interested: "auto" });
  assert.equal(rules.hubspot_add, "auto");
  assert.equal(rules.post_to_chat, "auto");
  assert.equal(parseRules({ post_to_chat: "ask" }).post_to_chat, "auto", "ask isn't a choice for posting");
  assert.equal(modeLabel("post_to_chat", "auto"), "On");
  assert.equal(modeLabel("answer_question", "auto"), "On its own");
});
