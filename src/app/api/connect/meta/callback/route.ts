import { exchangeCode, listAdAccounts, MetaError } from "@/lib/ads/meta";
import { backToAds, redirectTo, requestOrigin, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/meta/callback → Facebook sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error")) {
    return backToAds(request, { connect: "cancelled", message: url.searchParams.get("error_description") ?? "Facebook sign-in was cancelled." });
  }

  const pending = await takePending("meta");
  if (!pending) {
    // Locally Facebook returns to localhost, but the session lives on 127.0.0.1: hop over once.
    const origin = new URL(requestOrigin(request));
    if (origin.hostname === "localhost" && !url.searchParams.has("hop")) {
      url.searchParams.set("hop", "1");
      return redirectTo(`http://127.0.0.1${origin.port ? `:${origin.port}` : ""}${url.pathname}${url.search}`);
    }
    return backToAds(request, { connect: "error", message: "The Facebook sign-in took too long or started in another browser. Try again." });
  }
  if (!code || !state || state !== pending.state) return backToAds(request, { connect: "error", message: "The Facebook sign-in couldn't be verified. Try again." });

  const context = await routeContext();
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
