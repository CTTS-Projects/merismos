import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { readWebsiteAvatar } from "./website-avatar-image.ts";
import { websiteAvatarUrl } from "./website-avatar.ts";

test("website avatars look up only the hostname and use the local Merismos icon", () => {
  assert.equal(websiteAvatarUrl("https://GitHub.com/org/repo?private=example#section"), "/api/website-avatar?host=github.com");
  assert.equal(websiteAvatarUrl("www.merismos.io"), "/icon.svg");
});

test("website avatars reject placeholder responses and trim light or transparent margins", async () => {
  const red = { r: 170, g: 42, b: 30 };
  const icon = await sharp({ create: { width: 8, height: 8, channels: 4, background: { ...red, alpha: 1 } } }).png().toBuffer();
  const headers = { "content-type": "image/png", "content-location": "https://site.com/icon.png" };
  assert.equal(await readWebsiteAvatar(new Response(new Uint8Array(icon), { headers: { "content-type": "image/png" } })), null);
  assert.equal(await readWebsiteAvatar(new Response(new Uint8Array(icon), { status: 404, headers })), null);
  for (const background of ["white", "transparent"]) {
    const padded = await sharp(icon).extend({ top: 4, bottom: 4, left: 4, right: 4, background }).png().toBuffer();
    const result = await readWebsiteAvatar(new Response(new Uint8Array(padded), { headers }));
    assert.ok(result);
    const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 64);
    assert.equal(info.height, 64);
    assert.deepEqual([...data.subarray(0, 4)], [170, 42, 30, 255]);
  }
});

test("website avatars fall back for missing, internal and malformed addresses", () => {
  for (const value of [null, "", "localhost", "portal.local", "127.0.0.1", "fake.example", "https://user:pass@github.com", "https://github.com:8080", "javascript:alert(1)"]) {
    assert.equal(websiteAvatarUrl(value), null, String(value));
  }
});
