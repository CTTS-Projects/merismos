import { microsoftApp, MicrosoftAdsError, microsoftLoginUrl } from "@/lib/ads/microsoft";
import { acceptsRedirect, backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/microsoft/start → sends a signed-in member to Microsoft to connect their Microsoft Ads. */
export async function GET(request: Request) {
  const fail = (message: string) => backToAds(request, { connect: "error", platform: "microsoft", tab: "microsoft", message });
  if (!microsoftApp()) return fail("Microsoft Ads isn't set up yet: add MICROSOFT_ADS_CLIENT_ID, MICROSOFT_ADS_CLIENT_SECRET and MICROSOFT_ADS_DEVELOPER_TOKEN (docs/07, section 6).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response) return fail(context.status === 409 ? "Finish step 1 (Your business) first." : "Sign in to Merismos first.");
  if (!context.saved) return fail("Connecting Microsoft Ads needs sign-in and a database. Add your Supabase keys first.");

  const redirectUri = redirectUriFor(request, "microsoft");
  if (!acceptsRedirect(redirectUri)) return fail("Microsoft only allows connecting from localhost or your live https address.");
  try {
    return redirectTo(microsoftLoginUrl(redirectUri, await startPending("microsoft", redirectUri, context.workspace.id)));
  } catch (error) {
    return fail(error instanceof MicrosoftAdsError ? error.message : "Couldn't start the Microsoft sign-in.");
  }
}
