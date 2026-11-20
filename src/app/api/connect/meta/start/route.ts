import { backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { metaApp, metaLoginUrl } from "@/lib/ads/meta";
import { routeContext } from "@/lib/research/route-context";

/** Facebook only returns people to https addresses, or to plain-http localhost. */
function facebookAccepts(redirectUri: string): boolean {
  const { protocol, hostname } = new URL(redirectUri);
  return protocol === "https:" || hostname === "localhost";
}

/** GET /api/connect/meta/start → sends a signed-in member to Facebook to connect their ad account. */
export async function GET(request: Request) {
  if (!metaApp()) return backToAds(request, { connect: "error", message: "Facebook isn't set up yet: add META_APP_ID, META_APP_SECRET and META_LOGIN_CONFIG_ID to .env.local." });
  if (!hasEncryptionKey()) return backToAds(request, { connect: "error", message: "Add CONNECTOR_ENCRYPTION_KEY to .env.local first (run: openssl rand -base64 32)." });
  const context = await routeContext();
  if (context instanceof Response) {
    const message = context.status === 401 ? "Sign in to Merismos first." : context.status === 409 ? "Finish step 1 (Your business) first." : ((await context.json().catch(() => ({}))) as { error?: string }).error ?? "Sign in first.";
    return backToAds(request, { connect: "error", message });
  }
  if (!context.saved) return backToAds(request, { connect: "error", message: "Connecting ads needs sign-in and a database. Add your Supabase keys first." });

  const redirectUri = redirectUriFor(request, "meta");
  if (!facebookAccepts(redirectUri)) {
    return backToAds(request, {
      connect: "error",
      message: "Facebook only allows connecting from the computer running Merismos (open localhost:3000 there) or from your live https address. Connect once there and the ads show here too.",
    });
  }
  const state = await startPending("meta", redirectUri);
  return redirectTo(metaLoginUrl(redirectUri, state));
}
