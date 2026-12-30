import { acceptsRedirect, backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { metaApp, metaLoginUrl } from "@/lib/ads/meta";
import { metaSetupMessage } from "@/lib/ads/meta-config";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/meta/start → sends a signed-in member to Facebook to connect their ad account. */
export async function GET(request: Request) {
  if (!metaApp()) return backToAds(request, { connect: "error", message: metaSetupMessage() });
  if (!hasEncryptionKey()) return backToAds(request, { connect: "error", message: "This deployment needs a valid CONNECTOR_ENCRYPTION_KEY to save the Facebook connection." });
  const context = await routeContext();
  if (context instanceof Response) {
    const message = context.status === 401 ? "Sign in to Merismos first." : context.status === 409 ? "Finish step 1 (Your business) first." : ((await context.json().catch(() => ({}))) as { error?: string }).error ?? "Sign in first.";
    return backToAds(request, { connect: "error", message });
  }
  if (!context.saved) return backToAds(request, { connect: "error", message: "Connecting ads needs sign-in and a database. Add your Supabase keys first." });

  const redirectUri = redirectUriFor(request, "meta");
  if (!acceptsRedirect(redirectUri)) {
    return backToAds(request, {
      connect: "error",
      message: "Facebook only allows connecting from the computer running Merismos (open localhost:3000 there) or from your live https address. Connect once there and the ads show here too.",
    });
  }
  const state = await startPending("meta", redirectUri, context.workspace.id);
  return redirectTo(metaLoginUrl(redirectUri, state));
}
