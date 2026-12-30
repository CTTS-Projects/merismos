import { exchangeCode, listAdAccounts, MetaError } from "@/lib/ads/meta";
import { metaLoginFailure } from "@/lib/ads/meta-config";
import { backToAds, hopToLoopback, redirectUriFor, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/meta/callback → Facebook sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error")) {
    const reason = url.searchParams.get("error_description") ?? "";
    const cancelled = url.searchParams.get("error") === "access_denied" && ["", "user_denied"].includes(url.searchParams.get("error_reason") ?? "");
    const configurationError = metaLoginFailure(reason, redirectUriFor(request, "meta"));
    return backToAds(request, {
      connect: cancelled && !configurationError ? "cancelled" : "error",
      message: configurationError ?? (cancelled ? "Facebook sign-in was cancelled." : reason || "Facebook couldn’t finish signing in. Try again."),
    });
  }

  const pending = await takePending("meta");
  if (!pending) {
    const hop = hopToLoopback(request);
    if (hop) return hop;
    return backToAds(request, { connect: "error", message: "The Facebook sign-in took too long or started in another browser. Try again." });
  }
  if (!code || !state || state !== pending.state) return backToAds(request, { connect: "error", message: "The Facebook sign-in couldn't be verified. Try again." });

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return backToAds(request, { connect: "error", message: "Sign in to Merismos first, then connect Facebook." });

  try {
    const { token, expiresAt } = await exchangeCode(code, pending.redirectUri);
    const accounts = await listAdAccounts(token);
    if (accounts.length === 0) return backToAds(request, { connect: "error", message: "Facebook didn't share any ad accounts. Try again and tick your ad account when Facebook asks." });
    const saved = await saveConnection(context.supabase, context.workspace.id, "meta", { token, expiresAt, accounts });
    await audit(context.supabase, context.workspace.id, "ads.meta.connected", { accounts: accounts.length, accountId: saved.accountId });
    return backToAds(request, { connected: "meta" });
  } catch (error) {
    const message = error instanceof MetaError || error instanceof ConnectionError || error instanceof CryptoKeyError ? error.message : "Connecting Facebook failed unexpectedly. Try again.";
    if (!(error instanceof MetaError || error instanceof ConnectionError || error instanceof CryptoKeyError)) console.error("[connect/meta]", error);
    return backToAds(request, { connect: "error", message });
  }
}
