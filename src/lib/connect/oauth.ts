import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { ConnectionPlatform } from "@/lib/data/connections";
import { callbackUrl } from "./redirect.ts";

/**
 * The short-lived cookie that ties a platform's sign-in back to the person
 * who started it (the OAuth "state"), plus the redirect address used.
 */

/**
 * `secret` is only used by X (OAuth 1.0a), which pairs its request token with a secret.
 * `business` is where Connect was pressed, so the connection lands there even if
 * the person switches business while signing in on the platform.
 */
type Pending = { state: string; redirectUri: string; business?: string; secret?: string };

const cookieName = (platform: ConnectionPlatform) => `merismos_oauth_${platform}`;

/**
 * Where the platform sends people back: APP_URL, else the live site's main
 * domain (merismos.io, even when opened on www), else the address in use.
 * See callbackBase for the rules.
 */
export function redirectUriFor(request: Request, platform: ConnectionPlatform): string {
  return callbackUrl(
    { appUrl: process.env.APP_URL, vercelEnv: process.env.VERCEL_ENV, productionHost: process.env.VERCEL_PROJECT_PRODUCTION_URL, origin: requestOrigin(request) },
    platform,
  );
}

/**
 * The address the browser actually used. request.url can't be trusted for
 * this: the dev server reports localhost even for 127.0.0.1.
 */
export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export async function startPending(platform: ConnectionPlatform, redirectUri: string, business: string, preset?: { state: string; secret: string }): Promise<string> {
  const state = preset?.state ?? randomBytes(24).toString("base64url");
  const store = await cookies();
  store.set(cookieName(platform), JSON.stringify({ state, redirectUri, business, ...(preset ? { secret: preset.secret } : {}) } satisfies Pending), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return state;
}

export async function takePending(platform: ConnectionPlatform): Promise<Pending | null> {
  const store = await cookies();
  const raw = store.get(cookieName(platform))?.value;
  if (!raw) return null;
  store.delete(cookieName(platform));
  try {
    const parsed = JSON.parse(raw) as Pending;
    return parsed.state && parsed.redirectUri ? parsed : null;
  } catch {
    return null;
  }
}

/** Platforms only return people to https addresses, or to plain-http localhost. */
export function acceptsRedirect(redirectUri: string): boolean {
  const { protocol, hostname } = new URL(redirectUri);
  return protocol === "https:" || hostname === "localhost";
}

/**
 * Locally the platform returns to localhost, but the session cookie lives on
 * 127.0.0.1 if that's where the app was opened: hop over once and try again.
 */
export function hopToLoopback(request: Request): Response | null {
  const url = new URL(request.url);
  const origin = new URL(requestOrigin(request));
  if (origin.hostname !== "localhost" || url.searchParams.has("hop")) return null;
  url.searchParams.set("hop", "1");
  return redirectTo(`http://127.0.0.1${origin.port ? `:${origin.port}` : ""}${url.pathname}${url.search}`);
}

/**
 * Sends the person back to the Ads screen with a short message. Connect runs
 * in its own tab, so this goes through /connect/done, which hands the message
 * to the Ads tab that started it and closes (src/lib/connect/handoff.ts).
 */
export function backToAds(request: Request, params: Record<string, string>): Response {
  const url = new URL("/connect/done", requestOrigin(request));
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value.slice(0, 300));
  return NextResponse.redirect(url, 303);
}

/** A redirect whose headers stay editable, so cookies set during the request are kept. */
export function redirectTo(url: string): Response {
  return NextResponse.redirect(url, 303);
}
