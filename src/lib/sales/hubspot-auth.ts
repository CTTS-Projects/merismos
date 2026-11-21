import type { SupabaseClient } from "@supabase/supabase-js";
import { CryptoKeyError } from "@/lib/crypto";
import { getConnection, markExpired, updateToken, type Connection } from "@/lib/data/connections";
import { HubSpotError, hubspotServiceKey } from "./hubspot";
import { hubspotApp, refreshHubspotTokens } from "./hubspot-app";

/**
 * Which HubSpot a workspace reads. With the Merismos HubSpot app set up, each
 * workspace uses its own connection. Without it, the service key from
 * .env.local is used, which suits a single company only.
 */

export type HubSpotState =
  | { state: "not-set-up" }
  | { state: "service-key" }
  | { state: "not-connected" }
  | { state: "expired"; connection: Connection }
  | { state: "connected"; connection: Connection };

type Stored = { access: string; refresh: string };

export async function hubspotState(supabase: SupabaseClient, workspaceId: string): Promise<HubSpotState> {
  if (!hubspotApp()) return hubspotServiceKey() ? { state: "service-key" } : { state: "not-set-up" };
  try {
    const found = await getConnection(supabase, workspaceId, "hubspot");
    if (!found.connection) return { state: "not-connected" };
    return found.connection.status === "expired" ? { state: "expired", connection: found.connection } : { state: "connected", connection: found.connection };
  } catch (error) {
    if (error instanceof CryptoKeyError) return { state: "not-connected" };
    throw error;
  }
}

/** A token to read this workspace's HubSpot with, refreshed if it's about to run out, or null. */
export async function hubspotTokenFor(supabase: SupabaseClient, workspaceId: string): Promise<string | null> {
  if (!hubspotApp()) return hubspotServiceKey() ?? null;

  const found = await getConnection(supabase, workspaceId, "hubspot");
  if (!found.connection || found.connection.status === "expired") return null;
  let stored: Stored;
  try {
    stored = JSON.parse(found.token) as Stored;
  } catch {
    throw new HubSpotError("The saved HubSpot connection is damaged. Connect HubSpot again.", true);
  }
  const expiresAt = found.connection.tokenExpiresAt ? Date.parse(found.connection.tokenExpiresAt) : 0;
  if (expiresAt - Date.now() > 60_000) return stored.access;

  try {
    const fresh = await refreshHubspotTokens(stored.refresh);
    await updateToken(supabase, workspaceId, "hubspot", JSON.stringify({ access: fresh.access, refresh: fresh.refresh } satisfies Stored), fresh.expiresAt);
    return fresh.access;
  } catch (error) {
    if (error instanceof HubSpotError && error.expired) await markExpired(supabase, workspaceId, "hubspot");
    throw error;
  }
}
