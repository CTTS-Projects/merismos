import { startXSignIn, xApp, XAdsError } from "@/lib/ads/x";
import { backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/x/start → asks X for a sign-in token, then sends the member to X. */
export async function GET(request: Request) {
  const fail = (message: string) => backToAds(request, { connect: "error", platform: "x", tab: "x", message });
  if (!xApp()) return fail("X isn't set up yet: add X_ADS_CONSUMER_KEY and X_ADS_CONSUMER_SECRET (docs/07, section 5).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response) return fail(context.status === 409 ? "Finish step 1 (Your business) first." : "Sign in to Merismos first.");
  if (!context.saved) return fail("Connecting X needs sign-in and a database. Add your Supabase keys first.");

  const redirectUri = redirectUriFor(request, "x");
  try {
    const started = await startXSignIn(redirectUri);
    await startPending("x", redirectUri, context.workspace.id, { state: started.token, secret: started.secret });
    return redirectTo(started.authorizeUrl);
  } catch (error) {
    if (!(error instanceof XAdsError)) console.error("[connect/x]", error);
    return fail(error instanceof XAdsError ? error.message : "Couldn't start the X sign-in.");
  }
}
