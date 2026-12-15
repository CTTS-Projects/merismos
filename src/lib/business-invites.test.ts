import assert from "node:assert/strict";
import { test } from "node:test";
import { hashInviteToken, inviteEmail, inviteLink, isInviteToken, newInviteToken } from "./business-invites.ts";

test("invite tokens are long, random, and only stored as a hash", () => {
  const a = newInviteToken();
  const b = newInviteToken();
  assert.notEqual(a, b);
  assert.ok(isInviteToken(a));
  const hash = hashInviteToken(a);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hashInviteToken(` ${a} `), hash);
  assert.notEqual(hash, a);
});

test("only well-formed tokens reach the database", () => {
  assert.equal(isInviteToken(undefined), false);
  assert.equal(isInviteToken("short"), false);
  assert.equal(isInviteToken("a".repeat(43)), true);
  assert.equal(isInviteToken(`${"a".repeat(42)}'`), false);
});

test("the invite link and email", () => {
  const link = inviteLink("https://merismos.io/", "abc_DEF-123");
  assert.equal(link, "https://merismos.io/join?token=abc_DEF-123");
  const email = inviteEmail({ business: "Ade's <Bakery>", inviter: "owner@example.com", role: "editor", link });
  assert.equal(email.subject, "Join Ade's <Bakery> on Merismos");
  assert.ok(email.html.includes("Ade&#39;s &lt;Bakery&gt;") || email.html.includes("Ade's &lt;Bakery&gt;"));
  assert.ok(!email.html.includes("<Bakery>"));
  assert.ok(email.text.includes(link));
  assert.ok(email.text.includes("as an editor"));
  assert.ok(inviteEmail({ business: "X", inviter: "o", role: "owner", link }).text.includes("as an owner"));
});
