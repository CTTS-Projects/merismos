import { exchangeGoogleCode, GoogleAdsError, listGoogleAccounts } from "@/lib/ads/google";
import { backToAds, hopToLoopback, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/google/callback → Google sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string, connect = "error") => backToAds(request, { connect, platform: "google", tab: "google", message });
  const denied = url.searchParams.get("error");
  if (denied) return fail(denied === "access_denied" ? "Google sign-in was cancelled." : `Google said: ${denied}.`, "cancelled");

  const pending = await takePending("google");
  if (!pending) return hopToLoopback(request) ?? fail("The Google sign-in took too long or started in another browser. Try again.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== pending.state) return fail("The Google sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect Google Ads.");

  try {
    const tokens = await exchangeGoogleCode(code, pending.redirectUri);
    const accounts = await listGoogleAccounts(tokens.access);
    if (accounts.length === 0) return fail("This Google login can't see any Google Ads accounts. Sign in with the login you use at ads.google.com.");
    const saved = await saveConnection(context.supabase, context.workspace.id, "google", {
      token: JSON.stringify({ access: tokens.access, refresh: tokens.refresh }),
      expiresAt: tokens.expiresAt,
      accounts,
    });
    await audit(context.supabase, context.workspace.id, "ads.google.connected", { accounts: accounts.length, accountId: saved.accountId });
    return backToAds(request, { connected: "google", tab: "google" });
  } catch (error) {
    const known = error instanceof GoogleAdsError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/google]", error);
    return fail(known ? error.message : "Connecting Google Ads failed unexpectedly. Try again.");
  }
}
