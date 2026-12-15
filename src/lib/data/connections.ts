import type { SupabaseClient } from "@supabase/supabase-js";
import { decrypt, encrypt } from "@/lib/crypto";
import type { AdPlatformId } from "@/lib/ads/types";
import { isMissingSchema } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";

/** Saved platform connections. Tokens are encrypted before they're stored. */

export type ConnectionPlatform = AdPlatformId | "hubspot" | "instantly" | "apollo" | "calcom" | "search_console";

export type Connection = {
  id: string;
  platform: ConnectionPlatform;
  status: "active" | "expired";
  accountId: string | null;
  accountName: string | null;
  currency: string | null;
  accounts: { id: string; name: string; currency: string; active: boolean }[];
  tokenExpiresAt: string | null;
  updatedAt: string;
  /** What the daily check found wrong, or null. See src/lib/connect/health.ts. */
  problem: string | null;
  checkedAt: string | null;
};

type Row = {
  id: string;
  platform: ConnectionPlatform;
  status: "active" | "expired";
  account_id: string | null;
  account_name: string | null;
  currency: string | null;
  accounts: Connection["accounts"];
  token_ciphertext: string;
  token_expires_at: string | null;
  updated_at: string;
  // Added by migration 0007; missing until it has run.
  problem?: string | null;
  checked_at?: string | null;
  alerted?: string | null;
};

export class ConnectionError extends Error {}

function toConnection(row: Row): Connection {
  return {
    id: row.id,
    platform: row.platform,
    status: row.status,
    accountId: row.account_id,
    accountName: row.account_name,
    currency: row.currency,
    accounts: row.accounts ?? [],
    tokenExpiresAt: row.token_expires_at,
    updatedAt: row.updated_at,
    problem: row.problem ?? null,
    checkedAt: row.checked_at ?? null,
  };
}

export type ConnectionSummary = {
  status: Connection["status"];
  accountName: string | null;
  accountChosen: boolean;
  problem: string | null;
  checkedAt: string | null;
  tokenExpiresAt: string | null;
};

type SummaryRow = Pick<Row, "platform" | "status" | "account_id" | "account_name" | "problem" | "checked_at" | "token_expires_at">;

/** Every platform this workspace has connected, without reading any token. Empty when the table can't be read. */
export async function connectionSummaries(supabase: SupabaseClient, workspaceId: string): Promise<Partial<Record<ConnectionPlatform, ConnectionSummary>>> {
  type Result = { data: SummaryRow[] | null; error: unknown };
  let { data, error } = (await supabase.from("connections").select("platform, status, account_id, account_name, problem, checked_at, token_expires_at").eq("workspace_id", workspaceId)) as Result;
  // Before migration 0007 the check columns don't exist yet.
  if (error) ({ data, error } = (await supabase.from("connections").select("platform, status, account_id, account_name, token_expires_at").eq("workspace_id", workspaceId)) as Result);
  if (error || !data) return {};
  return Object.fromEntries(
    data.map((row) => [
      row.platform,
      { status: row.status, accountName: row.account_name, accountChosen: Boolean(row.account_id), problem: row.problem ?? null, checkedAt: row.checked_at ?? null, tokenExpiresAt: row.token_expires_at },
    ]),
  );
}

/** The connection plus its decrypted token, or null. setupNeeded means the connections table is missing. */
export async function getConnection(supabase: SupabaseClient, workspaceId: string, platform: ConnectionPlatform): Promise<{ connection: Connection; token: string } | { connection: null; setupNeeded: boolean }> {
  const { data, error } = await supabase.from("connections").select("*").eq("workspace_id", workspaceId).eq("platform", platform).maybeSingle();
  if (error) return { connection: null, setupNeeded: isMissingSchema(error) };
  if (!data) return { connection: null, setupNeeded: false };
  const row = data as Row;
  return { connection: toConnection(row), token: decrypt(row.token_ciphertext) };
}

export async function saveConnection(
  supabase: SupabaseClient,
  workspaceId: string,
  platform: ConnectionPlatform,
  values: { token: string; expiresAt: string | null; accounts: Connection["accounts"] },
): Promise<Connection> {
  // One usable account is picked automatically; with several, the person chooses.
  const usable = values.accounts.filter((account) => account.active);
  const chosen = usable.length === 1 ? usable[0] : values.accounts.length === 1 ? values.accounts[0] : null;
  const { data, error } = await supabase
    .from("connections")
    .upsert(
      {
        workspace_id: workspaceId,
        platform,
        status: "active",
        token_ciphertext: encrypt(values.token),
        token_expires_at: values.expiresAt,
        accounts: values.accounts,
        account_id: chosen?.id ?? null,
        account_name: chosen?.name ?? null,
        currency: chosen?.currency ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "workspace_id,platform" },
    )
    .select("*")
    .single();
  if (error) {
    if (isMissingSchema(error)) throw new ConnectionError(DB_UPDATE_NEEDED);
    // A platform the database doesn't accept yet means a newer migration hasn't run.
    if (error.code === "23514") throw new ConnectionError(DB_UPDATE_NEEDED);
    throw new ConnectionError(`Couldn't save the connection: ${error.message}`);
  }
  // A fresh connection starts with a clean bill of health.
  await clearProblem(supabase, workspaceId, platform);
  return { ...toConnection(data as Row), problem: null, checkedAt: new Date().toISOString() };
}

/** Forgets an earlier problem once the connection works again. */
export async function clearProblem(supabase: SupabaseClient, workspaceId: string, platform: ConnectionPlatform): Promise<void> {
  // Best effort: before migration 0007 these columns don't exist, which is fine.
  await supabase.from("connections").update({ problem: null, alerted: null, checked_at: new Date().toISOString() }).eq("workspace_id", workspaceId).eq("platform", platform);
}

/** Saves what the daily check found. Only the scheduled job (with the admin client) calls this. */
export async function recordCheck(
  supabase: SupabaseClient,
  workspaceId: string,
  platform: ConnectionPlatform,
  values: { problem: string | null; expired?: boolean; alerted?: string | null; tokenExpiresAt?: string | null; accounts?: Connection["accounts"] },
): Promise<void> {
  const update: Record<string, unknown> = { checked_at: new Date().toISOString(), problem: values.problem };
  if (values.expired) update.status = "expired";
  if (values.alerted !== undefined) update.alerted = values.alerted;
  if (values.tokenExpiresAt !== undefined) update.token_expires_at = values.tokenExpiresAt;
  if (values.accounts) update.accounts = values.accounts;
  const { error } = await supabase.from("connections").update(update).eq("workspace_id", workspaceId).eq("platform", platform);
  if (error) throw new ConnectionError(isMissingSchema(error) || error.code === "PGRST204" || error.code === "42703" ? DB_UPDATE_NEEDED : `Couldn't save the check: ${error.message}`);
}

export async function chooseAccount(supabase: SupabaseClient, workspaceId: string, platform: ConnectionPlatform, accountId: string): Promise<void> {
  const found = await getConnection(supabase, workspaceId, platform);
  if (!found.connection) throw new ConnectionError("Connect first.");
  const account = found.connection.accounts.find((item) => item.id === accountId);
  if (!account) throw new ConnectionError("That ad account isn't part of this connection.");
  const { error } = await supabase
    .from("connections")
    .update({ account_id: account.id, account_name: account.name, currency: account.currency, updated_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("platform", platform);
  if (error) throw new ConnectionError(`Couldn't save your choice: ${error.message}`);
}

/** Stores a refreshed token (HubSpot hands out a new one every 30 minutes). */
export async function updateToken(supabase: SupabaseClient, workspaceId: string, platform: ConnectionPlatform, token: string, expiresAt: string | null): Promise<void> {
  const { error } = await supabase
    .from("connections")
    .update({ token_ciphertext: encrypt(token), token_expires_at: expiresAt, status: "active", updated_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("platform", platform);
  if (error) throw new ConnectionError(`Couldn't save the refreshed connection: ${error.message}`);
}

/** problem is the platform's reason, shown on the Ads page until someone reconnects. */
export async function markExpired(supabase: SupabaseClient, workspaceId: string, platform: ConnectionPlatform, problem?: string): Promise<void> {
  await supabase.from("connections").update({ status: "expired", updated_at: new Date().toISOString() }).eq("workspace_id", workspaceId).eq("platform", platform);
  // Separate, so the status still changes before migration 0007 adds the column.
  if (problem) await supabase.from("connections").update({ problem }).eq("workspace_id", workspaceId).eq("platform", platform);
}

export async function removeConnection(supabase: SupabaseClient, workspaceId: string, platform: ConnectionPlatform): Promise<void> {
  const { error } = await supabase.from("connections").delete().eq("workspace_id", workspaceId).eq("platform", platform);
  if (error) throw new ConnectionError(`Couldn't disconnect: ${error.message}`);
}

export async function audit(supabase: SupabaseClient, workspaceId: string, action: string, detail: object): Promise<void> {
  await supabase.from("audit_events").insert({ workspace_id: workspaceId, action, detail });
}
