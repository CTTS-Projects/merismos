import { cookies } from "next/headers";
import { exchangeGoogleCode, GoogleAdsError } from "@/lib/ads/google";
import { hopToLoopback, redirectTo, requestOrigin, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";
import { listSites, SEARCH_CONSOLE_SCOPE, SearchConsoleError } from "@/lib/seo/search-console";

const SEO_BACK_COOKIE = "merismos_seo_back";

/** GET /api/connect/search_console/callback → Google sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const store = await cookies();
  const saved = store.get(SEO_BACK_COOKIE)?.value ?? "";
  const back = /^\/pages\/seo(\/[0-9a-f-]{36})?$/.test(saved) ? saved : "/pages/seo";
  const done = (params: string) => {
    store.delete(SEO_BACK_COOKIE);
    return redirectTo(`${requestOrigin(request)}${back}?${params}`);
  };
  const fail = (message: string) => done(`sc_error=${encodeURIComponent(message.slice(0, 300))}`);
  const denied = url.searchParams.get("error");
  if (denied) return fail(denied === "access_denied" ? "Google sign-in was cancelled." : `Google said: ${denied}.`);

  const pending = await takePending("search_console");
  if (!pending) return hopToLoopback(request) ?? fail("The Google sign-in took too long or started in another browser. Try again.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== pending.state) return fail("The Google sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect Search Console.");

  try {
    const tokens = await exchangeGoogleCode(code, pending.redirectUri, { scope: SEARCH_CONSOLE_SCOPE, missing: "Google didn't share Search Console. Try again and tick the box for Search Console." });
    const sites = await listSites(tokens.access);
    if (!sites.some((site) => site.active)) return fail("This Google login has no Search Console properties. Add your website at search.google.com/search-console first, or sign in with the login that has it.");
    await saveConnection(context.supabase, context.workspace.id, "search_console", { token: JSON.stringify({ access: tokens.access, refresh: tokens.refresh }), expiresAt: tokens.expiresAt, accounts: sites });
    await audit(context.supabase, context.workspace.id, "seo.search_console.connected", { properties: sites.length });
    return done("sc=connected");
  } catch (error) {
    const known = error instanceof GoogleAdsError || error instanceof SearchConsoleError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/search_console]", error);
    return fail(known ? error.message : "Connecting Search Console failed unexpectedly. Try again.");
  }
}
