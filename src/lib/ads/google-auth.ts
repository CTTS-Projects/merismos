import type { SupabaseClient } from "@supabase/supabase-js";
import { markExpired, updateToken } from "@/lib/data/connections";
import { GoogleAdsError, refreshGoogleTokens } from "./google.ts";

/**
 * Google access tokens last an hour. The saved connection keeps the lasting
 * (refresh) token too, and swaps it for a fresh access token when needed.
 */

type Stored = { access: string; refresh: string };

export async function googleAccessToken(
  supabase: SupabaseClient,
  workspaceId: string,
  saved: { token: string; tokenExpiresAt: string | null },
  platform: "google" | "search_console" = "google",
): Promise<string> {
  let stored: Stored;
  try {
    stored = JSON.parse(saved.token) as Stored;
  } catch {
    throw new GoogleAdsError(`The saved Google connection is damaged. Reconnect ${platform === "google" ? "Google Ads" : "Search Console"}.`, true);
  }
  const expiresAt = saved.tokenExpiresAt ? Date.parse(saved.tokenExpiresAt) : 0;
  if (expiresAt - Date.now() > 60_000) return stored.access;

  try {
    const fresh = await refreshGoogleTokens(stored.refresh);
    await updateToken(supabase, workspaceId, platform, JSON.stringify({ access: fresh.access, refresh: fresh.refresh } satisfies Stored), fresh.expiresAt);
    return fresh.access;
  } catch (error) {
    if (error instanceof GoogleAdsError && error.expired) await markExpired(supabase, workspaceId, platform);
    throw error;
  }
}
