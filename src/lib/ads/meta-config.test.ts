import assert from "node:assert/strict";
import { test } from "node:test";
import { metaLoginFailure, metaSettings, metaSetupMessage } from "./meta-config.ts";

test("Facebook settings point to the missing variable and accept a complete configuration", () => {
  const settings = { META_APP_ID: "123", META_APP_SECRET: "example-value", META_LOGIN_CONFIG_ID: "   " };
  const missing = metaSettings(settings).missing;
  assert.deepEqual([...missing], ["META_LOGIN_CONFIG_ID"]);
  assert.match(metaSetupMessage(missing), /missing META_LOGIN_CONFIG_ID/);
  assert.deepEqual(metaSettings({ ...settings, META_LOGIN_CONFIG_ID: "456" }).missing, []);
});

test("Facebook login diagnostics identify configuration and callback address errors", () => {
  const callback = "https://www.merismos.io/api/connect/meta/callback";
  assert.ok(metaLoginFailure("redirect_uri is not allowed", callback)?.includes(callback));
  assert.match(metaLoginFailure("Invalid config_id") ?? "", /META_LOGIN_CONFIG_ID/);
  assert.equal(metaLoginFailure("The person cancelled"), null);
});
