import { backToAds, hopToLoopback, takePending } from "@/lib/connect/oauth";
import { CryptoKeyError } from "@/lib/crypto";
import { audit, ConnectionError, saveConnection } from "@/lib/data/connections";
import { routeContext } from "@/lib/research/route-context";
import { accountDetails, HubSpotError } from "@/lib/sales/hubspot";
import { exchangeHubspotCode } from "@/lib/sales/hubspot-app";

/** GET /api/connect/hubspot/callback → HubSpot sends people back here with a one-time code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fail = (message: string, connect = "error") => backToAds(request, { connect, platform: "hubspot", message });
  if (url.searchParams.get("error")) return fail(url.searchParams.get("error_description") ?? "HubSpot sign-in was cancelled.", "cancelled");

  const pending = await takePending("hubspot");
  if (!pending) return hopToLoopback(request) ?? fail("The HubSpot sign-in took too long or started in another browser. Try again.");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== pending.state) return fail("The HubSpot sign-in couldn't be verified. Try again.");

  const context = await routeContext(pending.business);
  if (context instanceof Response || !context.saved) return fail("Sign in to Merismos first, then connect HubSpot.");

  try {
    const tokens = await exchangeHubspotCode(code, pending.redirectUri);
    const details = await accountDetails(tokens.access).catch(() => null);
    const hubId = tokens.hubId ?? (details?.portalId ? String(details.portalId) : "unknown");
    await saveConnection(context.supabase, context.workspace.id, "hubspot", {
      token: JSON.stringify({ access: tokens.access, refresh: tokens.refresh }),
      expiresAt: tokens.expiresAt,
      accounts: [{ id: hubId, name: `HubSpot account ${hubId}`, currency: details?.companyCurrency ?? "USD", active: true }],
    });
    await audit(context.supabase, context.workspace.id, "sales.hubspot.connected", { hubId });
    return backToAds(request, { connected: "hubspot" });
  } catch (error) {
    const known = error instanceof HubSpotError || error instanceof ConnectionError || error instanceof CryptoKeyError;
    if (!known) console.error("[connect/hubspot]", error);
    return fail(known ? error.message : "Connecting HubSpot failed unexpectedly. Try again.");
  }
}
