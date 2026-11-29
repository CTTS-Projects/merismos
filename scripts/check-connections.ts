/**
 * Checks the Facebook (Meta), Google Ads, TikTok and X app keys from this
 * computer, without signing anyone in and without printing any key:
 *
 *   npm run check:connect
 *
 * - Meta: do the App ID and Secret belong together, are the settings Meta
 *   needs before App Review filled in, and how many people can connect while
 *   the app isn't approved yet.
 * - Google: is the Client ID and Secret a real pair, and which return
 *   addresses are registered on that OAuth client.
 * - TikTok: is the App ID a number, and do the App ID and Secret belong together.
 * - X: are these the OAuth 1.0a API Key and Secret, and does X accept the
 *   return address (it starts a sign-in that expires unused).
 *
 * Reads .env.local. Every key value, and anything that looks like one, is
 * hidden before printing.
 */
import { oauth1Header } from "../src/lib/ads/oauth1.ts";

const env = (name: string) => process.env[name]?.trim() ?? "";
const KEY_NAMES = ["META_APP_SECRET", "GOOGLE_ADS_CLIENT_ID", "GOOGLE_ADS_CLIENT_SECRET", "TIKTOK_APP_ID", "TIKTOK_APP_SECRET", "X_ADS_CONSUMER_KEY", "X_ADS_CONSUMER_SECRET"];
const secrets = KEY_NAMES.map(env).filter((value) => value.length >= 6);

/** Hides every key value, and any long code a platform echoes back. */
function hide(text: string): string {
  let out = text;
  for (const value of secrets) out = out.split(value).join("[hidden]");
  return out.replace(/[A-Za-z0-9_\-]{20,}/g, "[hidden]").slice(0, 300);
}

let failures = 0;
const ok = (text: string) => console.log(`  ✓ ${text}`);
const bad = (text: string, fix: string) => {
  failures += 1;
  console.log(`  ✗ ${text}\n      → ${fix}`);
};
const note = (text: string) => console.log(`  · ${text}`);

const base = env("APP_URL").replace(/\/+$/, "") || "https://merismos.io";
const LIVE = [...new Set([base, "https://merismos.io", "https://www.merismos.io"])];

async function google() {
  console.log("\nGoogle Ads");
  const clientId = env("GOOGLE_ADS_CLIENT_ID");
  const secret = env("GOOGLE_ADS_CLIENT_SECRET");
  if (!clientId || !secret) return bad("GOOGLE_ADS_CLIENT_ID or GOOGLE_ADS_CLIENT_SECRET is empty", "Copy both from Google Cloud → Google Auth Platform → Clients.");
  if (!/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId)) bad("The Client ID doesn't look like 123456789-abc….apps.googleusercontent.com", "Copy it again; the dash after the first number is part of it.");

  const token = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: "check-only", client_id: clientId, client_secret: secret, redirect_uri: `${base}/api/connect/google/callback`, grant_type: "authorization_code" }),
  });
  const error = ((await token.json().catch(() => ({}))) as { error?: string }).error;
  if (error === "invalid_grant") ok("Client ID and Secret are a valid pair");
  else bad(`Google rejected the Client ID and Secret (${error ?? token.status})`, "Copy both again from the same OAuth client. A new secret replaces the old one.");

  /** "" when Google accepts the address, otherwise Google's reason. */
  const refusal = async (address: string) => {
    const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: clientId, redirect_uri: address, response_type: "code", scope: "https://www.googleapis.com/auth/adwords", state: "check" })}`;
    const response = await fetch(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 merismos-check" } });
    const location = response.headers.get("location") ?? "";
    if (!location.includes("/signin/oauth/error")) return "";
    const authError = new URL(location, "https://accounts.google.com").searchParams.get("authError");
    return (authError && Buffer.from(authError.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8").match(/[a-z_]{6,}/)?.[0]) || "error";
  };
  /** Common slips: https for localhost, http for the live site, a trailing slash, www or not. */
  const nearMisses = (address: string) => {
    const swapped = address.startsWith("https://") ? address.replace("https://", "http://") : address.replace("http://", "https://");
    const www = address.includes("://www.") ? address.replace("://www.", "://") : address.replace("://", "://www.");
    return [swapped, `${address}/`, `${swapped}/`, www].filter((value) => value !== address);
  };

  const addresses = [...LIVE, "http://localhost:3000"].map((origin) => `${origin}/api/connect/google/callback`);
  for (const address of addresses) {
    const reason = await refusal(address);
    if (!reason) {
      ok(`${address} is registered`);
      continue;
    }
    const required = address.startsWith(base) || address.startsWith("http://localhost");
    if (!required) {
      note(`${address} is not registered (optional: add it too, so www works)`);
      continue;
    }
    let close = "";
    for (const variant of nearMisses(address)) if (!(await refusal(variant))) close = variant;
    if (close) bad(`${address} is not registered, but ${close} is`, `Edit that entry so it reads exactly ${address}, then Save.`);
    else bad(`${address} is not registered (${reason})`, "Add it under Authorized redirect URIs (not JavaScript origins) on this OAuth client, then wait 5 minutes.");
  }
}

async function meta() {
  console.log("\nFacebook (Meta)");
  const appId = env("META_APP_ID");
  const secret = env("META_APP_SECRET");
  if (!appId || !secret) return bad("META_APP_ID or META_APP_SECRET is empty", "Copy both from developers.facebook.com → your app → App settings → Basic.");
  if (!/^\d{6,25}$/.test(env("META_LOGIN_CONFIG_ID"))) bad("META_LOGIN_CONFIG_ID is empty or not a number", "Copy the Configuration ID from Facebook Login for Business → Configurations.");
  const graph = async (path: string, params: Record<string, string> = {}) => {
    const response = await fetch(`https://graph.facebook.com/v27.0/${path}?${new URLSearchParams({ ...params, access_token: `${appId}|${secret}` })}`);
    return (await response.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string } };
  };
  const app = await graph(appId, { fields: "name,privacy_policy_url,terms_of_service_url,category,app_domains,icon_url" });
  if (app.error) return bad(`Facebook didn't accept the App ID and Secret (${hide(app.error.message ?? "error")})`, "Copy both again from App settings → Basic (press Show for the secret).");
  ok(`App ID and Secret are a valid pair (app “${app.name}”)`);

  // Meta won't review the app, or let it go Live, until these are filled in.
  const settings: [string, boolean, string][] = [
    ["Privacy policy URL", Boolean(app.privacy_policy_url), `${base}/privacy`],
    ["Terms of service URL", Boolean(app.terms_of_service_url), `${base}/terms`],
    ["Category", Boolean(app.category), "Business and pages"],
    ["App domains", Array.isArray(app.app_domains) && app.app_domains.length > 0, new URL(base).hostname],
    ["App icon", typeof app.icon_url === "string" && !app.icon_url.includes("/rsrc.php/"), "docs/meta-review/merismos-icon-1024.png"],
  ];
  for (const [label, filled, value] of settings) {
    if (filled) ok(`${label} is filled in`);
    else bad(`${label} ${label === "App icon" ? "is still the default one" : "is empty"}`, `App settings → Basic → ${label}: ${value}`);
  }

  const roles = await graph(`${appId}/roles`);
  const people = Array.isArray(roles.data) ? roles.data.length : 0;
  if (people) note(`${people} ${people === 1 ? "person has" : "people have"} a role on the app. Until Meta approves it and it's Live, only they can connect; anyone else sees “App not active” (docs/10).`);
}

async function tiktok() {
  console.log("\nTikTok");
  const appId = env("TIKTOK_APP_ID");
  const secret = env("TIKTOK_APP_SECRET");
  if (!appId || !secret) return bad("TIKTOK_APP_ID or TIKTOK_APP_SECRET is empty", "Copy both from business-api.tiktok.com/portal → My Apps → your app.");
  if (!/^\d{10,25}$/.test(appId)) return bad("TIKTOK_APP_ID isn't a number", "The App ID is a long number (about 19 digits). A 40-character code is the Secret or an access token.");
  if (!/^[0-9a-f]{40}$/i.test(secret)) note("TIKTOK_APP_SECRET isn't the usual 40-character code; checking anyway");
  const response = await fetch("https://business-api.tiktok.com/open_api/v1.3/oauth2/access_token/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ app_id: appId, secret, auth_code: "check-only" }),
  });
  const data = (await response.json().catch(() => ({}))) as { code?: number; message?: string };
  const message = data.message ?? "";
  if (/does not exist|secret key provided is incorrect|app_id/i.test(message)) bad("TikTok doesn't recognise this App ID and Secret together", "Copy both again from the same app's detail page. If the app is still in review, wait for approval.");
  else ok(`App ID and Secret are accepted (TikTok only rejected the made-up sign-in code: ${hide(message) || data.code})`);
  note(`Return address to register as the Advertiser redirect URL: ${base}/api/connect/tiktok/callback`);
}

async function x() {
  console.log("\nX");
  const consumerKey = env("X_ADS_CONSUMER_KEY");
  const consumerSecret = env("X_ADS_CONSUMER_SECRET");
  if (!consumerKey || !consumerSecret) return bad("X_ADS_CONSUMER_KEY or X_ADS_CONSUMER_SECRET is empty", "Copy the API Key and Secret from console.x.com → your app → Keys and tokens.");
  if (/:1:ci$/.test(Buffer.from(consumerKey, "base64").toString("utf8"))) {
    return bad("X_ADS_CONSUMER_KEY is the OAuth 2.0 Client ID", "Use the OAuth 1.0a API Key and Secret (also called Consumer Key and Secret) from Keys and tokens instead.");
  }
  if (/[-_]/.test(consumerSecret)) note("X_ADS_CONSUMER_SECRET has dashes or underscores, which OAuth 2.0 Client Secrets have; API Key Secrets usually don't");
  for (const origin of LIVE) {
    const callback = `${origin}/api/connect/x/callback`;
    const url = "https://api.x.com/oauth/request_token";
    const response = await fetch(url, { method: "POST", headers: { Authorization: oauth1Header("POST", url, { consumerKey, consumerSecret }, {}, { oauth_callback: callback }) } });
    const text = await response.text();
    if (response.ok && text.includes("oauth_callback_confirmed=true")) ok(`Keys work, and X accepts ${callback}`);
    else if (/"code":\s*32/.test(text)) {
      const shaped = /^[A-Za-z0-9]{25}$/.test(consumerKey) && /^[A-Za-z0-9]{50}$/.test(consumerSecret);
      return bad(
        "X didn't accept the API Key and Secret together (code 32)",
        shaped
          ? "Both look like OAuth 1.0a keys, so they're likely from different regenerations. Press Regenerate once under API Key and Secret and copy both values from that same screen."
          : "Copy them again from Keys and tokens → API Key and Secret (25 and 50 characters).",
      );
    }
    else if (/"code":\s*415/.test(text) || /Callback URL not approved/i.test(text)) {
      if (origin === base) bad(`X doesn't accept ${callback}`, "Add it, exactly, to the app's callback URLs in console.x.com (User authentication settings).");
      else note(`X doesn't accept ${callback} (optional)`);
    } else bad(`X answered ${response.status}: ${hide(text)}`, "Check the app has OAuth 1.0a turned on with Read and write permission.");
  }
}

console.log(`Checking app keys from .env.local. Live address: ${base}`);
for (const check of [meta, google, tiktok, x]) {
  try {
    await check();
  } catch (error) {
    bad(`Couldn't finish this check: ${hide(error instanceof Error ? error.message : String(error))}`, "Check the internet connection and try again.");
  }
}
console.log(failures ? `\n${failures} thing${failures === 1 ? "" : "s"} to fix.` : "\nAll good.");
process.exitCode = failures ? 1 : 0;
