import assert from "node:assert/strict";
import { test } from "node:test";
import { resendSendError } from "./email.ts";

test("Resend errors distinguish an invalid key, restricted sending and an unverified domain", () => {
  const from = "Merismos <reports@updates.merismos.io>";
  assert.match(resendSendError(401, { name: "validation_error", message: "API key is invalid" }, from), /deployed RESEND_API_KEY/);
  assert.match(resendSendError(403, { name: "restricted_api_key" }, from), /sending permissions/);
  assert.match(resendSendError(403, { name: "suspended_api_key" }, from), /suspended/);
  assert.match(resendSendError(403, { name: "validation_error", message: "The updates.merismos.io domain is not verified." }, from), /updates\.merismos\.io.*DNS/);
  assert.match(resendSendError(403, { name: "validation_error", message: "You can only send testing emails to your own email address." }, from), /test sender/);
  assert.match(resendSendError(403, {}, from), /Resend → Logs/);
});
