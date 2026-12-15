import { exchangeTikTokCode, listTikTokAccounts, TikTokError } from "@/lib/ads/tiktok";
import { backToAds, hopToLoopback, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/tiktok/callback → TikTok sends people back here with a one-time auth_code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string, connect = "error") => backToAds(request, { connect, platform: "tiktok", tab: "tiktok", message });

  const pending = await takePending("tiktok");
  if (!pending) return hopToLoopback(request) ?? fail("The TikTok sign-in took too long or started in another browser. Try again.");
  const code = url.searchParams.get("auth_code") ?? url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code) return fail("TikTok sign-in was cancelled.", "cancelled");
  if (!state || state !== pending.state) return fail("The TikTok sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect TikTok.");

  try {
    const tokens = await exchangeTikTokCode(code);
    const accounts = await listTikTokAccounts(tokens.access);
    if (accounts.length === 0) return fail("TikTok didn't share any ad accounts. Try again and tick your ad account when TikTok asks.");
    const saved = await saveConnection(context.supabase, context.workspace.id, "tiktok", {
      token: JSON.stringify({ access: tokens.access, refresh: tokens.refresh }),
      expiresAt: tokens.expiresAt,
      accounts,
    });
    await audit(context.supabase, context.workspace.id, "ads.tiktok.connected", { accounts: accounts.length, accountId: saved.accountId });
    return backToAds(request, { connected: "tiktok", tab: "tiktok" });
  } catch (error) {
    const known = error instanceof TikTokError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/tiktok]", error);
    return fail(known ? error.message : "Connecting TikTok failed unexpectedly. Try again.");
  }
}
