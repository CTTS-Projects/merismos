import { tiktokApp, tiktokLoginUrl, TikTokError } from "@/lib/ads/tiktok";
import { backToAds, redirectTo, redirectUriFor, startPending } from "@/lib/connect/oauth";
import { hasEncryptionKey } from "@/lib/crypto";
import { routeContext } from "@/lib/research/route-context";

/** GET /api/connect/tiktok/start → sends a signed-in member to TikTok to connect their ad accounts. */
export async function GET(request: Request) {
  const fail = (message: string) => backToAds(request, { connect: "error", platform: "tiktok", tab: "tiktok", message });
  if (!tiktokApp()) return fail("TikTok isn't set up yet: add TIKTOK_APP_ID and TIKTOK_APP_SECRET (docs/07, section 4).");
  if (!hasEncryptionKey()) return fail("Add CONNECTOR_ENCRYPTION_KEY first (run: openssl rand -base64 32).");
  const context = await routeContext();
  if (context instanceof Response) return fail(context.status === 409 ? "Finish step 1 (Your business) first." : "Sign in to Merismos first.");
  if (!context.saved) return fail("Connecting TikTok needs sign-in and a database. Add your Supabase keys first.");

  const redirectUri = redirectUriFor(request, "tiktok");
  if (!redirectUri.startsWith("https://")) return fail("TikTok only returns people to an https address. Connect TikTok on merismos.io.");
  try {
    const url = tiktokLoginUrl(redirectUri, await startPending("tiktok", redirectUri, context.workspace.id));
    return redirectTo(url);
  } catch (error) {
    return fail(error instanceof TikTokError ? error.message : "Couldn't start the TikTok sign-in.");
  }
}
