import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { ConnectionPlatform } from "@/lib/data/connections";

/**
 * The short-lived cookie that ties a platform's sign-in back to the person
 * who started it (the OAuth "state"), plus the redirect address used.
 */

/** `secret` is only used by X (OAuth 1.0a), which pairs its request token with a secret. */
type Pending = { state: string; redirectUri: string; secret?: string };

const cookieName = (platform: ConnectionPlatform) => `merismos_oauth_${platform}`;

/**
 * Where the platform sends people back. APP_URL wins when set (production).
 * Locally, 127.0.0.1 becomes localhost because platforms only accept
 * plain-http redirects to localhost; the callback bounces back to 127.0.0.1.
 */
export function redirectUriFor(request: Request, platform: ConnectionPlatform): string {
  const configured = process.env.APP_URL?.trim().replace(/\/$/, "");
  const origin = new URL(requestOrigin(request));
  const local = origin.hostname === "127.0.0.1" ? `http://localhost${origin.port ? `:${origin.port}` : ""}` : origin.origin;
  return `${configured || local}/api/connect/${platform}/callback`;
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

export async function startPending(platform: ConnectionPlatform, redirectUri: string, preset?: { state: string; secret: string }): Promise<string> {
  const state = preset?.state ?? randomBytes(24).toString("base64url");
  const store = await cookies();
  store.set(cookieName(platform), JSON.stringify({ state, redirectUri, ...(preset ? { secret: preset.secret } : {}) } satisfies Pending), {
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

/** Sends the person back to the Ads screen with a short message. */
export function backToAds(request: Request, params: Record<string, string>): Response {
  const url = new URL("/ads", requestOrigin(request));
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value.slice(0, 300));
  return NextResponse.redirect(url, 303);
}

/** A redirect whose headers stay editable, so cookies set during the request are kept. */
export function redirectTo(url: string): Response {
  return NextResponse.redirect(url, 303);
}
