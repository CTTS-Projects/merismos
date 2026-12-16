import type { SupabaseClient } from "@supabase/supabase-js";
import { isPlatformError, PLATFORM_NAMES, type LiveAdPlatform } from "@/lib/ads/check";
import { listGoogleAccounts } from "@/lib/ads/google";
import { googleAccessToken } from "@/lib/ads/google-auth";
import { inspectMetaToken, listAdAccounts } from "@/lib/ads/meta";
import { listLinkedInAccounts } from "@/lib/ads/linkedin";
import { listMicrosoftAccounts } from "@/lib/ads/microsoft";
import { listTikTokAccounts } from "@/lib/ads/tiktok";
import { freshAccess } from "@/lib/ads/token-refresh";
import { listXAccounts } from "@/lib/ads/x";
import { CryptoKeyError } from "@/lib/crypto";
import { getConnection, recordCheck, type Connection } from "@/lib/data/connections";
import { accountGone, alertKey, endingSoon, isPassing, shouldAlert, type Health } from "./health-rules.ts";

/**
 * The daily connection check (src/app/api/cron/connections). For each saved
 * ad connection it asks the platform, with the saved login, which ad accounts
 * it can still see. That also renews what can be renewed (Google swaps its
 * refresh token for a fresh access token, which keeps it alive). Anything
 * broken is saved on the connection, so the Ads page shows it, and the
 * workspace gets one email per new problem.
 */

type Accounts = Connection["accounts"];

/** Asks the platform which ad accounts this login can see. Throws the platform's own error if it can't. */
async function visibleAccounts(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform, connection: Connection, token: string): Promise<{ accounts: Accounts; endsAt?: string | null; problem?: string }> {
  if (platform === "meta") {
    const info = await inspectMetaToken(token);
    if (!info.valid) return { accounts: [], endsAt: info.endsAt, problem: info.reason ?? undefined };
    return { accounts: await listAdAccounts(token), endsAt: info.endsAt };
  }
  if (platform === "google") {
    const access = await googleAccessToken(supabase, workspaceId, { token, tokenExpiresAt: connection.tokenExpiresAt });
    return { accounts: await listGoogleAccounts(access) };
  }
  if (platform === "tiktok") {
    const stored = JSON.parse(token) as { access: string };
    return { accounts: await listTikTokAccounts(stored.access) };
  }
  if (platform === "linkedin") {
    const access = await freshAccess(supabase, workspaceId, "linkedin", { token, tokenExpiresAt: connection.tokenExpiresAt });
    // Without a refresh token LinkedIn asks again after 60 days: say so a week ahead.
    const stored = JSON.parse(token) as { refresh?: string | null };
    return { accounts: await listLinkedInAccounts(access), endsAt: stored.refresh ? null : connection.tokenExpiresAt };
  }
  if (platform === "microsoft") {
    const access = await freshAccess(supabase, workspaceId, "microsoft", { token, tokenExpiresAt: connection.tokenExpiresAt });
    return { accounts: await listMicrosoftAccounts(access) };
  }
  const stored = JSON.parse(token) as { token: string; secret: string };
  return { accounts: await listXAccounts(stored) };
}

export type CheckOutcome = { platform: LiveAdPlatform; health: Health; alert: boolean };

/** Checks one saved connection and records the result. null when there's nothing saved. */
export async function checkConnection(supabase: SupabaseClient, workspaceId: string, platform: LiveAdPlatform, alerted: string | null): Promise<CheckOutcome | null> {
  const found = await getConnection(supabase, workspaceId, platform);
  if (!found.connection) return null;
  const { connection, token } = found;
  const name = PLATFORM_NAMES[platform].short;

  let health: Health;
  let endsAt: string | null | undefined;
  let accounts: Accounts | undefined;
  if (connection.status === "expired") {
    health = { kind: "broken", message: connection.problem ?? `Reconnect ${name} to continue.`, expired: true };
  } else {
    try {
      const seen = await visibleAccounts(supabase, workspaceId, platform, connection, token);
      endsAt = seen.endsAt;
      if (seen.problem) health = { kind: "broken", message: seen.problem, expired: true };
      else if (seen.accounts.length === 0) health = { kind: "broken", message: `${name} no longer shares any ad accounts with Merismos. Reconnect and tick your ad account.`, expired: false };
      else if (accountGone(connection.accountId, seen.accounts)) {
        health = { kind: "broken", message: `Merismos can't see the ad account “${connection.accountName ?? connection.accountId}” any more. Reconnect and tick it, or pick another account.`, expired: false };
      } else {
        accounts = seen.accounts;
        const ends = endsAt === undefined ? connection.tokenExpiresAt : endsAt;
        // Google's, Microsoft's and HubSpot's saved expiry is the hour-long access token, which renews itself.
        // LinkedIn's only matters without a refresh token (visibleAccounts gives null otherwise).
        health = (platform === "meta" || platform === "linkedin") && ends && endingSoon(ends) ? { kind: "ending", endsAt: ends } : { kind: "ok" };
      }
    } catch (error) {
      if (isPlatformError(error)) {
        if (!error.expired && isPassing(error.message)) health = { kind: "unknown", message: error.message };
        else health = { kind: "broken", message: error.message, expired: error.expired };
      } else if (error instanceof CryptoKeyError) {
        health = { kind: "unknown", message: error.message };
      } else if (error instanceof SyntaxError) {
        health = { kind: "broken", message: `The saved ${name} connection is damaged. Reconnect ${name}.`, expired: true };
      } else {
        console.error("[connect/health]", platform, error);
        health = { kind: "unknown", message: "The check failed unexpectedly." };
      }
    }
  }

  // Can't tell right now: leave what was saved alone and try again tomorrow.
  if (health.kind === "unknown") return { platform, health, alert: false };

  const alert = shouldAlert(alerted, health);
  await recordCheck(supabase, workspaceId, platform, {
    problem: health.kind === "broken" ? health.message : null,
    expired: health.kind === "broken" && health.expired,
    // Working again clears what was said, so a later problem is reported afresh.
    alerted: health.kind === "ok" ? null : undefined,
    tokenExpiresAt: platform === "meta" && endsAt !== undefined ? endsAt : undefined,
    // Keep the list of ad accounts current, so newly added ones can be picked.
    accounts: accounts && accounts.length ? accounts : undefined,
  });
  return { platform, health, alert };
}

/** Marks that the workspace has been told, so the same problem isn't emailed twice. */
export async function markAlerted(supabase: SupabaseClient, workspaceId: string, outcome: CheckOutcome): Promise<void> {
  const key = alertKey(outcome.health);
  if (key) await supabase.from("connections").update({ alerted: key }).eq("workspace_id", workspaceId).eq("platform", outcome.platform);
}
