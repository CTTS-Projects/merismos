import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { AdPlatformId } from "@/lib/ads/types";

/**
 * The short-lived cookie that ties a platform's sign-in back to the person
 * who started it (the OAuth "state"), plus the redirect address used.
 */

type Pending = { state: string; redirectUri: string };

const cookieName = (platform: AdPlatformId) => `merismos_oauth_${platform}`;

/**
 * Where the platform sends people back. APP_URL wins when set (production).
 * Locally, 127.0.0.1 becomes localhost because platforms only accept
 * plain-http redirects to localhost; the callback bounces back to 127.0.0.1.
 */
export function redirectUriFor(request: Request, platform: AdPlatformId): string {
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

export async function startPending(platform: AdPlatformId, redirectUri: string): Promise<string> {
  const state = randomBytes(24).toString("base64url");
  const store = await cookies();
  store.set(cookieName(platform), JSON.stringify({ state, redirectUri } satisfies Pending), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/",
  });
  return state;
}

export async function takePending(platform: AdPlatformId): Promise<Pending | null> {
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
