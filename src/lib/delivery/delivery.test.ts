import assert from "node:assert/strict";
import { test } from "node:test";
import { emailContent, googleChatPayload, parseTarget, slackPayload, teamsPayload, type ReportContent } from "./format.ts";

const report: ReportContent = {
  weekOf: "2026-11-23",
  headline: "Leads up <18%> & cheaper",
  sections: [{ title: "Ads", items: [{ text: "46 leads from $1,240", label: "observed" }] }],
  nextTest: { title: "Add reviews", why: "Customers mention speed." },
};

test("email destinations: cleans, dedupes and rejects bad addresses", () => {
  const ok = parseTarget("email", " A@Example.com, b@example.com;a@example.com ");
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.ok && ok.recipients, ["a@example.com", "b@example.com"]);
  assert.equal(parseTarget("email", "").ok, false);
  assert.equal(parseTarget("email", "not-an-email").ok, false);
  assert.equal(parseTarget("email", Array.from({ length: 11 }, (_, i) => `p${i}@x.co`).join(",")).ok, false);
});

test("chat destinations: only the real services' https links are accepted", () => {
  assert.equal(parseTarget("slack", "https://hooks.slack.com/services/T0/B0/abcd1234").ok, true);
  assert.equal(parseTarget("slack", "http://hooks.slack.com/services/T0/B0/abcd").ok, false);
  assert.equal(parseTarget("slack", "https://hooks.slack.com.evil.io/services/x").ok, false);
  assert.equal(parseTarget("slack", "https://169.254.169.254/latest").ok, false);
  assert.equal(parseTarget("google_chat", "https://chat.googleapis.com/v1/spaces/AAA/messages?key=k&token=t").ok, true);
  assert.equal(parseTarget("google_chat", "https://chat.googleapis.com/v1/spaces/AAA/messages").ok, false);
  assert.equal(parseTarget("teams", "https://prod-12.westus.logic.azure.com:443/workflows/abc/triggers/manual/paths/invoke?sig=x").ok, true);
  assert.equal(parseTarget("teams", "https://default123.ab.environment.api.powerplatform.com/powerautomate/automations/direct/workflows/x").ok, true);
  assert.equal(parseTarget("teams", "https://example.com/webhook").ok, false);
  assert.equal(parseTarget("teams", "https://user:pass@prod.logic.azure.com/x").ok, false);
  // The label never contains the whole secret link.
  const slack = parseTarget("slack", "https://hooks.slack.com/services/T0/B0/secretTOKEN");
  assert.ok(slack.ok && !slack.label.includes("secret"));
});

test("message formats carry the headline and next step, and email escapes HTML", () => {
  assert.equal(slackPayload(report, "https://merismos.io").text, report.headline);
  assert.match(googleChatPayload(report, "https://merismos.io").text, /Do this next:\* Add reviews/);
  const card = teamsPayload(report, "https://merismos.io").attachments[0].content;
  assert.equal(card.type, "AdaptiveCard");
  assert.ok(card.body.some((block) => block.text === report.headline));
  const email = emailContent(report, "https://merismos.io");
  assert.ok(email.html.includes("Leads up &lt;18%&gt; &amp; cheaper"));
  assert.ok(!email.html.includes("<18%>"));
  assert.match(email.text, /Open Merismos: https:\/\/merismos\.io\/reports/);
});
