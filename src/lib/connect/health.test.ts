import assert from "node:assert/strict";
import test from "node:test";
import { accountGone, alertEmail, alertKey, endingSoon, isPassing, metaEndedReason, shouldAlert, type Health } from "./health-rules.ts";

const NOW = Date.parse("2026-11-29T06:00:00Z");

test("health: a connection is 'ending soon' inside ten days, not before", () => {
  assert.equal(endingSoon("2026-12-05T00:00:00Z", NOW), true);
  assert.equal(endingSoon("2027-01-19T09:15:54Z", NOW), false);
  assert.equal(endingSoon(null, NOW), false);
  assert.equal(endingSoon("not a date", NOW), false);
});

test("health: the same problem is only emailed once, and a new one is emailed again", () => {
  const broken: Health = { kind: "broken", message: "Facebook ended the connection.", expired: true };
  assert.equal(shouldAlert(null, broken), true);
  assert.equal(shouldAlert(alertKey(broken), broken), false);
  assert.equal(shouldAlert(alertKey(broken), { kind: "broken", message: "Something else.", expired: false }), true);
  // A warning about the same end date isn't repeated; a later end date is new.
  const ending: Health = { kind: "ending", endsAt: "2026-12-05T09:00:00Z" };
  assert.equal(shouldAlert(alertKey(ending), { kind: "ending", endsAt: "2026-12-05T18:00:00Z" }), false);
  assert.equal(shouldAlert(alertKey(ending), { kind: "ending", endsAt: "2027-02-01T09:00:00Z" }), true);
  assert.equal(shouldAlert(null, { kind: "ok" }), false);
  assert.equal(shouldAlert(null, { kind: "unknown", message: "Couldn't reach Facebook." }), false);
});

test("health: network trouble and rate limits aren't reported as broken", () => {
  assert.equal(isPassing("Couldn't reach Facebook. Try again in a minute."), true);
  assert.equal(isPassing("Facebook's rate limit was reached. Try again in a few minutes."), true);
  assert.equal(isPassing("X hasn't approved Merismos for the Ads API yet."), false);
});

test("health: a chosen account the login can't see any more counts as gone", () => {
  assert.equal(accountGone("act_1", [{ id: "act_2" }]), true);
  assert.equal(accountGone("act_1", [{ id: "act_1" }, { id: "act_2" }]), false);
  assert.equal(accountGone(null, [{ id: "act_2" }]), false);
});

test("health: Facebook's reasons for ending a connection are named", () => {
  assert.match(metaEndedReason(458), /removed/);
  assert.match(metaEndedReason(460), /password/);
  assert.match(metaEndedReason(463), /ran out/);
  assert.match(metaEndedReason(undefined), /Reconnect Facebook/);
});

test("health: the alert email says what broke, what's ending, and links to Ads", () => {
  const email = alertEmail(
    "CheckTag <ads>",
    [
      { platform: "Facebook", health: { kind: "broken", message: "Facebook ended the connection after a password change. Reconnect Facebook to continue.", expired: true } },
      { platform: "TikTok", health: { kind: "ending", endsAt: "2026-12-05T09:00:00Z" } },
    ],
    "https://merismos.io/",
  );
  assert.equal(email.subject, "Facebook stopped working in Merismos");
  assert.match(email.text, /TikTok will stop working on 5 December/);
  assert.match(email.text, /https:\/\/merismos\.io\/ads/);
  assert.ok(email.html.includes("CheckTag &lt;ads&gt;"), "workspace names are escaped");
  assert.equal(alertEmail("W", [{ platform: "Facebook", health: { kind: "ending", endsAt: "2026-12-05T09:00:00Z" } }], "https://merismos.io").subject, "Reconnect Facebook soon");
});
