import { linkedinApp, linkedinLoginUrl, LinkedInError } from "@/lib/ads/linkedin";
import { acceptsRedirect, backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/linkedin/start → sends a signed-in member to LinkedIn to connect their ad accounts. */
export async function GET(request: Request) {
  const fail = (message: string) => backToAds(request, { connect: "error", platform: "linkedin", tab: "linkedin", message });
  if (!linkedinApp()) return fail("LinkedIn isn't set up yet: add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET (docs/07, section 3).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response) return fail(context.status === 409 ? "Finish step 1 (Your business) first." : "Sign in to Merismos first.");
  if (!context.saved) return fail("Connecting LinkedIn needs sign-in and a database. Add your Supabase keys first.");

  const redirectUri = redirectUriFor(request, "linkedin");
  if (!acceptsRedirect(redirectUri)) return fail("LinkedIn only allows connecting from localhost or your live https address.");
  try {
    return redirectTo(linkedinLoginUrl(redirectUri, await startPending("linkedin", redirectUri, context.workspace.id)));
  } catch (error) {
    return fail(error instanceof LinkedInError ? error.message : "Couldn't start the LinkedIn sign-in.");
  }
}
