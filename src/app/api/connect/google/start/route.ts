import { googleApp, googleLoginUrl } from "@/lib/ads/google";
import { acceptsRedirect, backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/google/start → sends a signed-in member to Google to connect their Google Ads. */
export async function GET(request: Request) {
  const fail = (message: string) => backToAds(request, { connect: "error", platform: "google", tab: "google", message });
  if (!googleApp()) return fail("Google Ads isn't set up yet: add GOOGLE_ADS_CLIENT_ID and GOOGLE_ADS_CLIENT_SECRET (docs/07, section 1).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response) return fail(context.status === 409 ? "Finish step 1 (Your business) first." : "Sign in to Merismos first.");
  if (!context.saved) return fail("Connecting Google Ads needs sign-in and a database. Add your Supabase keys first.");

  const redirectUri = redirectUriFor(request, "google");
  if (!acceptsRedirect(redirectUri)) return fail("Google only allows connecting from the computer running Merismos (open localhost:3000 there) or from your live https address.");
  const state = await startPending("google", redirectUri, context.workspace.id);
  return redirectTo(googleLoginUrl(redirectUri, state));
}
