import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { authEmails, confirmUrl, hookPayload, isLinkType, linkTarget, safePath, type HookPayload } from "./content.ts";
import { hookKey, signWebhook, verifyWebhook } from "./webhook.ts";

const secret = `v1,whsec_${randomBytes(32).toString("base64")}`;
const now = 1_766_400_000;

function payload(type: string, extra: Partial<HookPayload["email_data"]> = {}, user: Partial<HookPayload["user"]> = {}): HookPayload {
  return hookPayload.parse({
    user: { id: "u1", email: "owner@example.com", ...user },
    email_data: {
      token: "123456",
      token_hash: "hash_abc",
      redirect_to: "https://www.merismos.io/auth/callback?next=%2Fonboarding",
      email_action_type: type,
      site_url: "https://merismos.io",
      token_new: "",
      token_hash_new: "",
      ...extra,
    },
  });
}

test("a body signed with the hook secret passes", () => {
  const body = JSON.stringify(payload("signup"));
  const signature = signWebhook(secret, "msg_1", now, body);
  assert.deepEqual(verifyWebhook(secret, { id: "msg_1", timestamp: String(now), signature }, body, now), { ok: true });
});

test("any one of several signatures can match (secret rotation)", () => {
  const body = "{}";
  const other = `v1,whsec_${randomBytes(32).toString("base64")}`;
  const signature = `${signWebhook(other, "msg_1", now, body)} ${signWebhook(secret, "msg_1", now, body)}`;
  assert.equal(verifyWebhook(secret, { id: "msg_1", timestamp: String(now), signature }, body, now).ok, true);
});

test("a changed body, another secret, another id or an old timestamp fail", () => {
  const body = JSON.stringify(payload("signup"));
  const signature = signWebhook(secret, "msg_1", now, body);
  const headers = { id: "msg_1", timestamp: String(now), signature };
  assert.equal(verifyWebhook(secret, headers, body.replace("owner", "attacker"), now).ok, false);
  assert.equal(verifyWebhook(`v1,whsec_${randomBytes(32).toString("base64")}`, headers, body, now).ok, false);
  assert.equal(verifyWebhook(secret, { ...headers, id: "msg_2" }, body, now).ok, false);
  assert.equal(verifyWebhook(secret, headers, body, now + 301).ok, false);
  assert.equal(verifyWebhook(secret, headers, body, now - 301).ok, false);
  assert.equal(verifyWebhook(secret, { ...headers, signature: null }, body, now).ok, false);
  assert.equal(verifyWebhook(secret, { ...headers, signature: signature.replace("v1,", "v2,") }, body, now).ok, false);
});

test("the secret is read with or without its v1,whsec_ prefix, and junk is refused", () => {
  const raw = randomBytes(32).toString("base64");
  assert.ok(hookKey(`v1,whsec_${raw}`)?.equals(Buffer.from(raw, "base64")));
  assert.ok(hookKey(`whsec_${raw}`));
  assert.equal(hookKey(""), null);
  assert.equal(hookKey("v1,whsec_not base64!"), null);
  assert.equal(hookKey("v1,whsec_c2hvcnQ="), null);
});

test("links open the site the person signed up on, and keep where they were going", () => {
  assert.deepEqual(linkTarget({ redirect_to: "https://www.merismos.io/auth/callback?next=%2Fjoin%3Ftoken%3Dabc", site_url: "https://merismos.io" }, "https://merismos.io"), {
    origin: "https://www.merismos.io",
    next: "/join?token=abc",
  });
  assert.deepEqual(linkTarget({ redirect_to: "http://localhost:3000/auth/callback?next=%2Fonboarding", site_url: "https://merismos.io" }), { origin: "http://localhost:3000", next: "/onboarding" });
});

test("links never point at another site or an outside next", () => {
  assert.deepEqual(linkTarget({ redirect_to: "https://evil.example/auth/callback?next=%2F", site_url: "https://merismos.io" }, "https://merismos.io"), { origin: "https://merismos.io", next: null });
  assert.deepEqual(linkTarget({ redirect_to: "http://merismos.io/auth/callback", site_url: "https://merismos.io" }), { origin: "https://merismos.io", next: null });
  assert.equal(linkTarget({ redirect_to: "https://merismos.io/auth/callback?next=%2F%2Fevil.example", site_url: "https://merismos.io" }).next, null);
  assert.equal(linkTarget({ redirect_to: "https://merismos.io/auth/callback?next=https%3A%2F%2Fevil.example", site_url: "https://merismos.io" }).next, null);
  assert.deepEqual(linkTarget({ redirect_to: "", site_url: "" }), { origin: "https://merismos.io", next: null });
  assert.equal(safePath("/\\evil.example"), null);
});

test("sign-up email: branded, to the right person, link to the confirm page", () => {
  const [email, ...rest] = authEmails(payload("signup"));
  assert.equal(rest.length, 0);
  assert.equal(email.to, "owner@example.com");
  assert.equal(email.subject, "Confirm your email for Merismos");
  const link = confirmUrl("https://www.merismos.io", "hash_abc", "signup", "/onboarding");
  assert.equal(link, "https://www.merismos.io/auth/confirm?token_hash=hash_abc&type=signup&next=%2Fonboarding");
  assert.ok(email.html.includes(link.replace(/&/g, "&amp;")));
  assert.ok(email.text.includes(link));
  assert.ok(email.html.includes("#b5321e"));
  assert.ok(email.html.includes("merismos</td>"));
  assert.ok(!/supabase/i.test(email.html + email.text));
});

test("password reset always goes to the new-password page", () => {
  const [email] = authEmails(payload("recovery", { redirect_to: "https://merismos.io/auth/callback?next=%2Fagent" }));
  assert.equal(email.subject, "Reset your Merismos password");
  assert.ok(email.text.includes("type=recovery&next=%2Freset-password"));
});

test("email change: token_hash goes to the new address and token_hash_new to the current one", () => {
  const emails = authEmails(payload("email_change", { token_hash: "for_new", token_hash_new: "for_current" }, { new_email: "new@example.com" }));
  assert.equal(emails.length, 2);
  const toNew = emails.find((email) => email.to === "new@example.com");
  const toCurrent = emails.find((email) => email.to === "owner@example.com");
  assert.ok(toNew?.text.includes("token_hash=for_new&"));
  assert.ok(toCurrent?.text.includes("token_hash=for_current&"));
});

test("a code-only email shows the code and no button", () => {
  const [email] = authEmails(payload("reauthentication"));
  assert.ok(email.html.includes("123456"));
  assert.ok(!email.html.includes("/auth/confirm"));
});

test("notices go out; unknown types and missing tokens send nothing", () => {
  const [notice] = authEmails(payload("password_changed_notification"), { contactEmail: "help@example.com" });
  assert.equal(notice.subject, "Your Merismos password was changed");
  assert.ok(notice.text.includes("help@example.com"));
  assert.deepEqual(authEmails(payload("something_new")), []);
  assert.deepEqual(authEmails(payload("signup", { token_hash: "" })), []);
});

test("whatever is in the address or link is escaped in the HTML", () => {
  const [email] = authEmails(payload("signup", {}, { email: `"><script>x</script>@example.com` }));
  assert.ok(!email.html.includes("<script>"));
  assert.ok(email.html.includes("&lt;script&gt;"));
});

test("only Supabase's email link types are accepted on the confirm page", () => {
  for (const type of ["signup", "invite", "magiclink", "recovery", "email_change", "email"]) assert.equal(isLinkType(type), true);
  for (const type of ["sms", "", null, "reauthentication", "__proto__"]) assert.equal(isLinkType(type), false);
});
