import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { canMatch, cleanCurrency, fbcFromClick, hashEmail, hashSiteKey, isMetaPixel, isSiteKey, isTikTokPixel, metaEvent, newSiteKey, normalPhone, tiktokEvent, type ConversionEvent } from "./rules.ts";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

test("conversions: email and phone are normalised, then hashed", () => {
  assert.equal(hashEmail("  Pat.Lee@Example.COM "), sha("pat.lee@example.com"));
  assert.equal(hashEmail("not an email"), null);
  assert.equal(hashEmail(null), null);
  assert.equal(normalPhone("+44 (0)20 7946 0018"), "4402079460018");
  assert.equal(normalPhone("0044 20 7946 0018"), "442079460018");
  assert.equal(normalPhone("12"), null);
  assert.equal(fbcFromClick("AbC123", 1700000000000), "fb.1.1700000000000.AbC123");
  assert.equal(fbcFromClick("", 1), null);
  assert.equal(cleanCurrency(" usd "), "USD");
  assert.equal(cleanCurrency("dollars"), null);
});

test("conversions: Meta gets hashed data, a browser marks a website event, value only with a currency", () => {
  const lead: ConversionEvent = { name: "Lead", id: "lead-1", time: 1700000000, email: "pat@example.com", url: "https://merismos.io/p/x", ip: "203.0.113.9", userAgent: "Mozilla/5.0", fbclid: "abc" };
  const body = metaEvent(lead) as { action_source: string; user_data: Record<string, unknown>; custom_data?: unknown; event_source_url: string };
  assert.equal(body.action_source, "website");
  assert.deepEqual(body.user_data.em, [sha("pat@example.com")]);
  assert.equal(body.user_data.fbc, "fb.1.1700000000000.abc");
  assert.equal(body.user_data.client_ip_address, "203.0.113.9");
  assert.equal(body.custom_data, undefined);
  assert.ok(!JSON.stringify(body).includes("pat@example.com"));

  const sale = metaEvent({ name: "Purchase", id: "order-1", time: 1700000000, email: "pat@example.com", value: 49, currency: "usd" }) as { action_source: string; custom_data: unknown };
  assert.equal(sale.action_source, "system_generated");
  assert.deepEqual(sale.custom_data, { value: 49, currency: "USD" });
});

test("conversions: TikTok gets its own event names and hashed data", () => {
  const body = tiktokEvent({ name: "Lead", id: "lead-1", time: 1700000000, email: "Pat@Example.com", phone: "+1 415 555 0100", ttclid: "tt1", url: "https://merismos.io/p/x" }) as { event: string; user: Record<string, string>; page: { url: string } };
  assert.equal(body.event, "SubmitForm");
  assert.equal(body.user.email, sha("pat@example.com"));
  assert.equal(body.user.phone, sha("+14155550100"));
  assert.equal(body.user.ttclid, "tt1");
  assert.equal(body.page.url, "https://merismos.io/p/x");
  assert.equal((tiktokEvent({ name: "Purchase", id: "o", time: 1 }) as { event: string }).event, "Purchase");
});

test("conversions: something to match on is required; ids and keys have the right shape", () => {
  assert.equal(canMatch({ name: "Lead", id: "x", time: 1 }), false);
  assert.equal(canMatch({ name: "Lead", id: "x", time: 1, ip: "1.2.3.4" }), false);
  assert.equal(canMatch({ name: "Lead", id: "x", time: 1, ip: "1.2.3.4", userAgent: "UA" }), true);
  assert.equal(canMatch({ name: "Lead", id: "x", time: 1, ttclid: "t" }), true);
  assert.ok(isMetaPixel("123456789012345") && !isMetaPixel("12ab"));
  assert.ok(isTikTokPixel("C1A2B3C4D5E6F7G8H9I0") && !isTikTokPixel("c1a2b3"));
  const key = newSiteKey();
  assert.ok(isSiteKey(key.key), key.key);
  assert.equal(key.hash, hashSiteKey(key.key));
  assert.equal(key.hint, key.key.slice(-4));
  assert.ok(!isSiteKey("msk_short"));
});
