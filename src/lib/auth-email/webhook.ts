import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Checks that a request really comes from Supabase Auth. Supabase signs its
 * hooks the Standard Webhooks way: HMAC-SHA256 over "id.timestamp.body" with
 * the secret shown when the hook is made ("v1,whsec_<base64>").
 */

export type WebhookHeaders = { id: string | null; timestamp: string | null; signature: string | null };
export type VerifyResult = { ok: true } | { ok: false; reason: string };

/** Five minutes either way, so a captured request can't be replayed later. */
const TOLERANCE_SECONDS = 5 * 60;

export function hookKey(secret: string): Buffer | null {
  const base64 = secret.trim().replace(/^v1,/, "").replace(/^whsec_/, "");
  if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const key = Buffer.from(base64, "base64");
  return key.length >= 16 ? key : null;
}

export function verifyWebhook(secret: string, headers: WebhookHeaders, body: string, nowSeconds = Math.floor(Date.now() / 1000)): VerifyResult {
  const key = hookKey(secret);
  if (!key) return { ok: false, reason: "The hook secret isn't in Supabase's v1,whsec_… format." };
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return { ok: false, reason: "Missing webhook signature headers." };
  if (!/^\d+$/.test(timestamp)) return { ok: false, reason: "Bad webhook timestamp." };
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) return { ok: false, reason: "The webhook timestamp is too old or too far ahead." };

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  // Several signatures can arrive while a secret is being rotated: any match will do.
  for (const part of signature.split(" ")) {
    const [version, value] = part.split(",", 2);
    if (version !== "v1" || !value) continue;
    const given = Buffer.from(value, "base64");
    if (given.length === expected.length && timingSafeEqual(given, expected)) return { ok: true };
  }
  return { ok: false, reason: "The webhook signature doesn't match." };
}

/** Signs a body the way Supabase does. Used by the tests. */
export function signWebhook(secret: string, id: string, timestamp: number, body: string): string {
  const key = hookKey(secret);
  if (!key) throw new Error("Bad secret");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}
