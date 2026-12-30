import assert from "node:assert/strict";
import { test } from "node:test";
import { resendSendError } from "./email.ts";
import { addEmailFooter } from "./footer.ts";

test("Resend errors distinguish an invalid key, restricted sending and an unverified domain", () => {
  const from = "Merismos <reports@updates.merismos.io>";
  assert.match(resendSendError(401, { name: "validation_error", message: "API key is invalid" }, from), /deployed RESEND_API_KEY/);
  assert.match(resendSendError(403, { name: "restricted_api_key" }, from), /sending permissions/);
  assert.match(resendSendError(403, { name: "suspended_api_key" }, from), /suspended/);
  assert.match(resendSendError(403, { name: "validation_error", message: "The updates.merismos.io domain is not verified." }, from), /updates\.merismos\.io.*DNS/);
  assert.match(resendSendError(403, { name: "validation_error", message: "You can only send testing emails to your own email address." }, from), /test sender/);
  assert.match(resendSendError(403, {}, from), /Resend → Logs/);
});

test("company footer sits inside the HTML body and includes a text equivalent", () => {
  const result = addEmailFooter({ html: "<html><body><p>Reset your password</p></body></html>", text: "Reset your password" }, {
    company: "Smith & Co",
    postalAddress: "25 Example Street\nLagos",
    contactEmail: "support@example.com",
    privacyUrl: "https://merismos.io/privacy",
  });
  assert.match(result.html, /Smith &amp; Co<\/strong><br>25 Example Street<br>Lagos/);
  assert.match(result.html, /Privacy policy<\/a><\/p>\s*<\/div><\/body>/);
  assert.match(result.text, /Smith & Co\n25 Example Street\nLagos\nsupport@example.com/);
  assert.doesNotMatch(result.text, /unsubscribe/i);
});
