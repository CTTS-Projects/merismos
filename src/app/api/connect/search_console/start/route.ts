import { cookies } from "next/headers";
import { googleApp, googleLoginUrl } from "@/lib/ads/google";
import { acceptsRedirect, redirectTo, redirectUriFor, requestOrigin, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";
import { SEARCH_CONSOLE_SCOPE } from "@/lib/seo/search-console";

const SEO_BACK_COOKIE = "merismos_seo_back";
const backPath = (value: string | null) => (value && /^\/pages\/seo(\/[0-9a-f-]{36})?$/.test(value) ? value : "/pages/seo");

/** GET /api/connect/search_console/start?back=/pages/seo/<id> → Google, to read Search Console (read-only). */
export async function GET(request: Request) {
  const back = backPath(new URL(request.url).searchParams.get("back"));
  const fail = (message: string) => redirectTo(`${requestOrigin(request)}${back}?sc_error=${encodeURIComponent(message)}`);
  if (!googleApp()) return fail("Google isn't set up yet: add GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET (docs/07, section 1).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first.");

  const redirectUri = redirectUriFor(request, "search_console");
  if (!acceptsRedirect(redirectUri)) return fail("Google only allows connecting from localhost or your live https address.");
  const state = await startPending("search_console", redirectUri, context.workspace.id);
  (await cookies()).set(SEO_BACK_COOKIE, back, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
  return redirectTo(googleLoginUrl(redirectUri, state, SEARCH_CONSOLE_SCOPE));
}
