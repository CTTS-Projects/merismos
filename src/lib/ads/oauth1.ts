import { createHmac, randomBytes } from "node:crypto";

/**
 * OAuth 1.0a request signing (HMAC-SHA1), which the X Ads API still uses.
 * Every request is signed with the app's consumer secret and, once the
 * person has connected, their token secret.
 */

export type OAuth1Credentials = { consumerKey: string; consumerSecret: string; token?: string; tokenSecret?: string };

/** RFC 3986 encoding, which OAuth 1.0a requires (stricter than encodeURIComponent). */
export function percentEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** The signature for one request. Exported so it can be tested against X's documented example. */
export function oauth1Signature(method: string, url: string, params: Record<string, string>, consumerSecret: string, tokenSecret = ""): string {
  const normalized = Object.entries(params)
    .map(([key, value]) => [percentEncode(key), percentEncode(value)] as const)
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const base = [method.toUpperCase(), percentEncode(url), percentEncode(normalized)].join("&");
  return createHmac("sha1", `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret)}`).update(base).digest("base64");
}

/**
 * The Authorization header for a request. Query parameters and form-encoded
 * body parameters must both be passed in `params`; extra oauth_* values
 * (oauth_callback, oauth_verifier) go in `oauthExtra`.
 */
export function oauth1Header(
  method: string,
  url: string,
  credentials: OAuth1Credentials,
  params: Record<string, string> = {},
  oauthExtra: Record<string, string> = {},
  now: { nonce: string; timestamp: string } = { nonce: randomBytes(16).toString("hex"), timestamp: String(Math.floor(Date.now() / 1000)) },
): string {
  const oauth: Record<string, string> = {
    oauth_consumer_key: credentials.consumerKey,
    oauth_nonce: now.nonce,
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: now.timestamp,
    oauth_version: "1.0",
    ...(credentials.token ? { oauth_token: credentials.token } : {}),
    ...oauthExtra,
  };
  const signature = oauth1Signature(method, url, { ...params, ...oauth }, credentials.consumerSecret, credentials.tokenSecret);
  const header = Object.entries({ ...oauth, oauth_signature: signature })
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, value]) => `${percentEncode(key)}="${percentEncode(value)}"`)
    .join(", ");
  return `OAuth ${header}`;
}
