import assert from "node:assert/strict";
import test from "node:test";
import { callbackBase, callbackUrl } from "./redirect.ts";

test("connect: the live site always returns people to its main domain", () => {
  // Opened on www, no APP_URL: still merismos.io, the address registered with each platform.
  assert.equal(callbackUrl({ vercelEnv: "production", productionHost: "merismos.io", origin: "https://www.merismos.io" }, "google"), "https://merismos.io/api/connect/google/callback");
  // APP_URL wins over everything.
  assert.equal(callbackBase({ appUrl: "https://merismos.io/", vercelEnv: "production", productionHost: "other.app", origin: "https://www.merismos.io" }), "https://merismos.io");
  // A malformed APP_URL is ignored rather than producing a broken address.
  assert.equal(callbackBase({ appUrl: "merismos.io", vercelEnv: "production", productionHost: "merismos.io", origin: "https://www.merismos.io" }), "https://merismos.io");
});

test("connect: previews and local copies use the address in the browser", () => {
  assert.equal(callbackBase({ vercelEnv: "preview", productionHost: "merismos.io", origin: "https://merismos-git-x.vercel.app" }), "https://merismos-git-x.vercel.app");
  assert.equal(callbackBase({ origin: "http://127.0.0.1:3000" }), "http://localhost:3000");
  assert.equal(callbackBase({ origin: "http://localhost:3000" }), "http://localhost:3000");
});
