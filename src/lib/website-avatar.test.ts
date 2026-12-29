import assert from "node:assert/strict";
import { test } from "node:test";
import { websiteAvatarUrl } from "./website-avatar.ts";

test("website avatars look up only the hostname and use the local Merismos icon", () => {
  assert.equal(websiteAvatarUrl("https://GitHub.com/org/repo?private=example#section"), "https://www.google.com/s2/favicons?domain=github.com&sz=64");
  assert.equal(websiteAvatarUrl("www.merismos.io"), "/icon.svg");
});

test("website avatars fall back for missing, internal and malformed addresses", () => {
  for (const value of [null, "", "localhost", "portal.local", "127.0.0.1", "fake.example", "https://user:pass@github.com", "https://github.com:8080", "javascript:alert(1)"]) {
    assert.equal(websiteAvatarUrl(value), null, String(value));
  }
});
