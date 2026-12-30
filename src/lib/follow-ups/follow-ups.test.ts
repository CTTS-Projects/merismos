import assert from "node:assert/strict";
import { test } from "node:test";
import { addEmailFooter } from "../delivery/footer.ts";
import { cleanSteps, compareGroups, firstName, nextSendAt, renderEmail } from "./rules.ts";

test("follow-ups: steps go out in order, with a subject and a body", () => {
  const body = "Thanks for getting in touch. Here is what happens next.";
  assert.equal(cleanSteps([]), "Add at least one email.");
  assert.equal(cleanSteps([{ day: 2, subject: "Hi", body }]), "Email 1 needs a subject.");
  assert.equal(cleanSteps([{ day: 1, subject: "Hello", body }, { day: 1, subject: "Again", body }]), "Email 2 must go out later than email 1.");
  assert.equal(cleanSteps([{ day: 90, subject: "Hello", body }]), "Email 1: the day must be between 0 and 60.");
  const steps = cleanSteps([{ day: "1", subject: "  Hello   {name} ", body: `${body}\n\n\n\nBye` }]);
  assert.ok(Array.isArray(steps));
  assert.deepEqual(steps[0], { day: 1, subject: "Hello {name}", body: `${body}\n\nBye` });
});

test("follow-ups: emails greet by first name and always say how to stop", () => {
  assert.equal(firstName("pat lee"), "Pat");
  assert.equal(firstName(""), "there");
  assert.equal(firstName("<script>"), "Script");
  const email = renderEmail({ day: 1, subject: "Hi {name}\nBcc: x", body: "Hello {NAME},\n\nA <b>line</b>." }, { name: "Pat Lee" });
  const rendered = addEmailFooter(email, {
    company: "Shop & Co",
    postalAddress: "17 Test Road\nLondon",
    contactEmail: "owner@example.com",
    preference: { label: "Unsubscribe", url: "https://merismos.io/u/abc" },
  });
  assert.equal(email.subject, "Hi Pat Bcc: x");
  assert.match(email.text, /^Hello Pat,/);
  assert.match(rendered.text, /Unsubscribe: https:\/\/merismos\.io\/u\/abc$/);
  assert.match(rendered.text, /17 Test Road\nLondon/);
  assert.match(rendered.html, /A &lt;b&gt;line&lt;\/b&gt;\./);
  assert.match(rendered.html, /Shop &amp; Co/);
  assert.match(rendered.html, /href="https:\/\/merismos\.io\/u\/abc"/);
});

test("follow-ups: each email is timed from when the lead arrived", () => {
  const arrived = new Date("2026-12-01T10:00:00Z");
  const steps = [{ day: 1, subject: "a", body: "b" }, { day: 4, subject: "c", body: "d" }];
  assert.equal(nextSendAt(arrived, steps, 1)?.toISOString(), "2026-12-05T10:00:00.000Z");
  assert.equal(nextSendAt(arrived, steps, 2), null);
});

test("follow-ups: the holdout comparison waits, then only calls clear differences", () => {
  assert.equal(compareGroups({ people: 200, customers: 20 }, { people: 20, customers: 1 }).state, "early");
  assert.equal(compareGroups({ people: 900, customers: 135 }, { people: 100, customers: 5 }).state, "better");
  assert.equal(compareGroups({ people: 900, customers: 45 }, { people: 100, customers: 6 }).state, "even");
  assert.equal(compareGroups({ people: 900, customers: 18 }, { people: 100, customers: 10 }).state, "worse");
});
