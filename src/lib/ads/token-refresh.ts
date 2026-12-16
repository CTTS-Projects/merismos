import type { SupabaseClient } from "@supabase/supabase-js";
import { markExpired, updateToken } from "@/lib/data/connections";
import { LinkedInError, refreshLinkedInTokens } from "./linkedin.ts";
import { MicrosoftAdsError, refreshMicrosoftTokens } from "./microsoft.ts";

/**
 * LinkedIn and Microsoft save {access, refresh}. Microsoft's access tokens last
 * an hour and LinkedIn's 60 days; this swaps the refresh token for a fresh one
 * when needed, and saves it (Microsoft may send a new refresh token each time).
 */

type Stored = { access: string; refresh: string | null };

export async function freshAccess(supabase: SupabaseClient, workspaceId: string, platform: "linkedin" | "microsoft", saved: { token: string; tokenExpiresAt: string | null }): Promise<string> {
  const name = platform === "linkedin" ? "LinkedIn" : "Microsoft Ads";
  const Failure = platform === "linkedin" ? LinkedInError : MicrosoftAdsError;
  let stored: Stored;
  try {
    stored = JSON.parse(saved.token) as Stored;
  } catch {
    throw new Failure(`The saved ${name} connection is damaged. Reconnect ${name}.`, true);
  }
  const expiresAt = saved.tokenExpiresAt ? Date.parse(saved.tokenExpiresAt) : Number.POSITIVE_INFINITY;
  if (expiresAt - Date.now() > 120_000) return stored.access;
  if (!stored.refresh) {
    await markExpired(supabase, workspaceId, platform);
    throw new Failure(`Your ${name} connection has expired. Reconnect ${name}.`, true);
  }
  try {
    const fresh = platform === "linkedin" ? await refreshLinkedInTokens(stored.refresh) : await refreshMicrosoftTokens(stored.refresh);
    await updateToken(supabase, workspaceId, platform, JSON.stringify({ access: fresh.access, refresh: fresh.refresh || stored.refresh } satisfies Stored), fresh.expiresAt);
    return fresh.access;
  } catch (error) {
    if ((error instanceof LinkedInError || error instanceof MicrosoftAdsError) && error.expired) await markExpired(supabase, workspaceId, platform);
    throw error;
  }
}
