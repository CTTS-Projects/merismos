import type { SupabaseClient } from "@supabase/supabase-js";
import { CryptoKeyError } from "@/lib/crypto";
import { getConnection, markExpired } from "@/lib/data/connections";
import { ApolloError } from "./apollo.ts";
import { CalcomError } from "./calcom.ts";
import { campaignStats, InstantlyError, listMailboxes } from "./instantly.ts";
import type { CampaignStats, Mailbox } from "./types.ts";

/**
 * Each workspace's own Instantly and Apollo keys, stored encrypted in the
 * connections table like every other connection.
 */

export type ToolState = "connected" | "not-connected" | "expired";

export type OutreachConnections = {
  instantly: { state: ToolState; mailboxes: Mailbox[]; error: string | null };
  apollo: { state: ToolState };
  calcom: { state: ToolState };
};

export type OutreachTool = "instantly" | "apollo" | "calcom";

export async function storedKey(supabase: SupabaseClient, workspaceId: string, platform: OutreachTool): Promise<string | null> {
  try {
    const found = await getConnection(supabase, workspaceId, platform);
    if (!found.connection || found.connection.status === "expired") return null;
    return found.token;
  } catch (error) {
    if (error instanceof CryptoKeyError) return null;
    throw error;
  }
}

/** Marks the connection expired when the platform says the key stopped working. */
export async function noteExpired(supabase: SupabaseClient, workspaceId: string, error: unknown): Promise<void> {
  if (error instanceof InstantlyError && error.expired) await markExpired(supabase, workspaceId, "instantly");
  if (error instanceof ApolloError && error.expired) await markExpired(supabase, workspaceId, "apollo");
  if (error instanceof CalcomError && error.expired) await markExpired(supabase, workspaceId, "calcom");
}

async function state(supabase: SupabaseClient, workspaceId: string, platform: OutreachTool): Promise<{ state: ToolState; token: string | null; saved: Mailbox[] }> {
  try {
    const found = await getConnection(supabase, workspaceId, platform);
    if (!found.connection) return { state: "not-connected", token: null, saved: [] };
    const saved = found.connection.accounts.map((account) => ({ email: account.id, ready: account.active, warmupScore: null, problem: account.active ? null : "Can't send right now" }));
    return found.connection.status === "expired" ? { state: "expired", token: null, saved } : { state: "connected", token: found.token, saved };
  } catch (error) {
    if (error instanceof CryptoKeyError) return { state: "expired", token: null, saved: [] };
    throw error;
  }
}

/** What's connected, with Instantly's mailboxes read fresh (they change as warm-up runs). */
export async function outreachConnections(supabase: SupabaseClient, workspaceId: string): Promise<OutreachConnections & { instantlyKey: string | null }> {
  const [instantly, apollo, calcom] = await Promise.all([state(supabase, workspaceId, "instantly"), state(supabase, workspaceId, "apollo"), state(supabase, workspaceId, "calcom")]);
  let mailboxes = instantly.saved;
  let error: string | null = null;
  let instantlyState = instantly.state;
  if (instantly.token) {
    try {
      mailboxes = await listMailboxes(instantly.token);
    } catch (caught) {
      if (caught instanceof InstantlyError) {
        error = caught.message;
        if (caught.expired) {
          instantlyState = "expired";
          await markExpired(supabase, workspaceId, "instantly");
        }
      } else throw caught;
    }
  }
  return {
    instantly: { state: instantlyState, mailboxes, error },
    apollo: { state: apollo.state },
    calcom: { state: calcom.state },
    instantlyKey: instantlyState === "connected" ? instantly.token : null,
  };
}

const statsCache = new Map<string, { at: number; stats: Map<string, CampaignStats & { status: number }> }>();

/** Instantly's numbers for these campaigns, kept for two minutes so the page stays quick. */
export async function recentStats(workspaceId: string, key: string, ids: string[]): Promise<Map<string, CampaignStats & { status: number }>> {
  const cacheKey = `${workspaceId}:${[...ids].sort().join(",")}`;
  const hit = statsCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 120_000) return hit.stats;
  const stats = await campaignStats(key, ids);
  statsCache.set(cacheKey, { at: Date.now(), stats });
  return stats;
}

export function forgetStats(workspaceId: string): void {
  for (const key of statsCache.keys()) if (key.startsWith(`${workspaceId}:`)) statsCache.delete(key);
}
