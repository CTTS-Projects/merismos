import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/join", "/p", "/m", "/u", "/auth", "/privacy", "/terms", "/data-deletion", "/welcome", "/connect/done", "/opengraph-image", "/twitter-image", "/robots.txt", "/sitemap.xml"];

/**
 * Refreshes the Supabase session on every navigation. Signed-out visitors see
 * the website at "/" and are sent to /login for anything else in the app.
 * In demo mode (no Supabase keys) it does nothing.
 * Pages and actions still verify the user themselves; this is only the gate.
 */
export async function proxy(request: NextRequest) {
  const config = supabaseConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Must run before anything else so a refreshed token reaches the response.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const isApi = pathname.startsWith("/api/");

  // merismos.io: the website for visitors, their workspace for members.
  if (!signedIn && pathname === "/") {
    const rewrite = NextResponse.rewrite(new URL("/welcome", request.url), { request });
    response.cookies.getAll().forEach((cookie) => rewrite.cookies.set(cookie));
    ["cache-control", "expires", "pragma"].forEach((header) => {
      const value = response.headers.get(header);
      if (value) rewrite.headers.set(header, value);
    });
    return rewrite;
  }

  if (!signedIn && !isPublic && !isApi) {
    return redirectKeepingCookies(request, response, "/login", { next: `${pathname}${search}` });
  }

  if (signedIn && pathname === "/login") {
    return redirectKeepingCookies(request, response, "/");
  }

  return response;
}

function redirectKeepingCookies(request: NextRequest, from: NextResponse, path: string, params: Record<string, string> = {}) {
  const url = request.nextUrl.clone();
  url.pathname = path;
  url.search = "";
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  ["cache-control", "expires", "pragma"].forEach((header) => {
    const value = from.headers.get(header);
    if (value) redirect.headers.set(header, value);
  });
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
