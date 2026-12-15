import { acceptsRedirect, backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";
import { hubspotApp, hubspotLoginUrl } from "@/lib/sales/hubspot-app";

/** GET /api/connect/hubspot/start → sends a signed-in member to HubSpot to connect their CRM (read-only). */
export async function GET(request: Request) {
  const fail = (message: string) => backToAds(request, { connect: "error", platform: "hubspot", message });
  if (!hubspotApp()) return fail("HubSpot isn't set up yet: add HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET to .env.local (docs/07, section 7).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY to .env.local first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response) return fail(context.status === 409 ? "Finish step 1 (Your business) first." : "Sign in to Merismos first.");
  if (!context.saved) return fail("Connecting HubSpot needs sign-in and a database. Add your Supabase keys first.");

  const redirectUri = redirectUriFor(request, "hubspot");
  if (!acceptsRedirect(redirectUri)) return fail("HubSpot only allows connecting from the computer running Merismos (open localhost:3000 there) or from your live https address.");
  const state = await startPending("hubspot", redirectUri, context.workspace.id);
  return redirectTo(hubspotLoginUrl(redirectUri, state));
}
