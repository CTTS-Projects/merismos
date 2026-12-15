import { finishXSignIn, listXAccounts, XAdsError } from "@/lib/ads/x";
import { backToAds, hopToLoopback, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/x/callback → X sends people back with oauth_token and oauth_verifier. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string, connect = "error") => backToAds(request, { connect, platform: "x", tab: "x", message });
  if (url.searchParams.get("denied")) return fail("X sign-in was cancelled.", "cancelled");

  const pending = await takePending("x");
  if (!pending) return hopToLoopback(request) ?? fail("The X sign-in took too long or started in another browser. Try again.");
  const token = url.searchParams.get("oauth_token");
  const verifier = url.searchParams.get("oauth_verifier");
  // OAuth 1.0a has no state: the request token itself ties the return to this browser.
  if (!token || !verifier || token !== pending.state || !pending.secret) return fail("The X sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect X.");

  try {
    const tokens = await finishXSignIn(token, pending.secret, verifier);
    const user = { token: tokens.token, secret: tokens.secret };
    const accounts = await listXAccounts(user);
    if (accounts.length === 0) return fail(`@${tokens.screenName || "this X login"} can't open any ads accounts. Sign in as the account that runs your X ads.`);
    const saved = await saveConnection(context.supabase, context.workspace.id, "x", { token: JSON.stringify(user), expiresAt: null, accounts });
    await audit(context.supabase, context.workspace.id, "ads.x.connected", { accounts: accounts.length, accountId: saved.accountId, screenName: tokens.screenName });
    return backToAds(request, { connected: "x", tab: "x" });
  } catch (error) {
    const known = error instanceof XAdsError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/x]", error);
    return fail(known ? error.message : "Connecting X failed unexpectedly. Try again.");
  }
}
