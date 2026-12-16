import { exchangeLinkedInCode, LinkedInError, listLinkedInAccounts } from "@/lib/ads/linkedin";
import { backToAds, hopToLoopback, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/linkedin/callback → LinkedIn sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string, connect = "error") => backToAds(request, { connect, platform: "linkedin", tab: "linkedin", message });
  const denied = url.searchParams.get("error");
  if (denied) return fail(denied === "user_cancelled_login" || denied === "user_cancelled_authorize" ? "LinkedIn sign-in was cancelled." : `LinkedIn said: ${(url.searchParams.get("error_description") ?? denied).slice(0, 160)}`, "cancelled");

  const pending = await takePending("linkedin");
  if (!pending) return hopToLoopback(request) ?? fail("The LinkedIn sign-in took too long or started in another browser. Try again.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== pending.state) return fail("The LinkedIn sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect LinkedIn.");

  try {
    const tokens = await exchangeLinkedInCode(code, pending.redirectUri);
    const accounts = await listLinkedInAccounts(tokens.access);
    if (accounts.length === 0) return fail("This LinkedIn login can't see any ad accounts. In Campaign Manager, give it the Campaign Manager or Account Manager role on your ad account.");
    const saved = await saveConnection(context.supabase, context.workspace.id, "linkedin", { token: JSON.stringify({ access: tokens.access, refresh: tokens.refresh }), expiresAt: tokens.expiresAt, accounts });
    await audit(context.supabase, context.workspace.id, "ads.linkedin.connected", { accounts: accounts.length, accountId: saved.accountId });
    return backToAds(request, { connected: "linkedin", tab: "linkedin" });
  } catch (error) {
    const known = error instanceof LinkedInError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/linkedin]", error);
    return fail(known ? error.message : "Connecting LinkedIn failed unexpectedly. Try again.");
  }
}
