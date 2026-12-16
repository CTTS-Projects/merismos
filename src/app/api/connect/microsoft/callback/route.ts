import { exchangeMicrosoftCode, listMicrosoftAccounts, MicrosoftAdsError } from "@/lib/ads/microsoft";
import { backToAds, hopToLoopback, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/microsoft/callback → Microsoft sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string, connect = "error") => backToAds(request, { connect, platform: "microsoft", tab: "microsoft", message });
  const denied = url.searchParams.get("error");
  if (denied) return fail(denied === "access_denied" ? "Microsoft sign-in was cancelled." : `Microsoft said: ${(url.searchParams.get("error_description") ?? denied).split("\n")[0].slice(0, 160)}`, "cancelled");

  const pending = await takePending("microsoft");
  if (!pending) return hopToLoopback(request) ?? fail("The Microsoft sign-in took too long or started in another browser. Try again.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== pending.state) return fail("The Microsoft sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect Microsoft Ads.");

  try {
    const tokens = await exchangeMicrosoftCode(code, pending.redirectUri);
    const accounts = await listMicrosoftAccounts(tokens.access);
    if (accounts.length === 0) return fail("This Microsoft login can't see any Microsoft Ads accounts. Sign in with the login you use at ads.microsoft.com.");
    const saved = await saveConnection(context.supabase, context.workspace.id, "microsoft", { token: JSON.stringify({ access: tokens.access, refresh: tokens.refresh }), expiresAt: tokens.expiresAt, accounts });
    await audit(context.supabase, context.workspace.id, "ads.microsoft.connected", { accounts: accounts.length, accountId: saved.accountId });
    return backToAds(request, { connected: "microsoft", tab: "microsoft" });
  } catch (error) {
    const known = error instanceof MicrosoftAdsError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/microsoft]", error);
    return fail(known ? error.message : "Connecting Microsoft Ads failed unexpectedly. Try again.");
  }
}
