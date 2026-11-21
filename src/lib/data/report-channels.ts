import type { SupabaseClient } from "@supabase/supabase-js";
import { CryptoKeyError, decrypt, encrypt } from "@/lib/crypto";
import type { DeliverableChannel } from "@/lib/delivery/send";
import type { DeliveryKind } from "@/lib/research/types";
import { isMissingSchema } from "@/lib/data/viewer";

/** Where each workspace's weekly summary goes. Chat links are stored encrypted. */

export type ReportChannel = { id: string; kind: DeliveryKind; label: string; recipients: string[] | null; createdAt: string };

type Row = { id: string; kind: DeliveryKind; label: string; recipients: string[] | null; secret_ciphertext?: string | null; created_at: string };

export class ChannelError extends Error {}

const MIGRATION = "Run supabase/migrations/0004_access_delivery_hubspot.sql in Supabase first (SQL Editor → paste → Run).";
const MAX_CHANNELS = 10;

const toChannel = (row: Row): ReportChannel => ({ id: row.id, kind: row.kind, label: row.label, recipients: row.recipients, createdAt: row.created_at });

export async function listChannels(supabase: SupabaseClient, workspaceId: string): Promise<{ channels: ReportChannel[]; setupNeeded: boolean }> {
  const { data, error } = await supabase.from("report_channels").select("id, kind, label, recipients, created_at").eq("workspace_id", workspaceId).order("created_at");
  if (error) {
    if (isMissingSchema(error)) return { channels: [], setupNeeded: true };
    throw new ChannelError(`Couldn't load where the summary goes: ${error.message}`);
  }
  return { channels: (data as Row[]).map(toChannel), setupNeeded: false };
}

/** Every destination with its link unlocked, for sending. Missing table means none yet. */
export async function channelsForDelivery(supabase: SupabaseClient, workspaceId: string): Promise<DeliverableChannel[]> {
  const { data, error } = await supabase.from("report_channels").select("id, kind, label, recipients, secret_ciphertext, created_at").eq("workspace_id", workspaceId).order("created_at");
  if (error) {
    if (isMissingSchema(error)) return [];
    throw new ChannelError(`Couldn't load where the summary goes: ${error.message}`);
  }
  return (data as Row[]).map((row) => {
    let secret: string | null = null;
    if (row.secret_ciphertext) {
      try {
        secret = decrypt(row.secret_ciphertext);
      } catch (failure) {
        if (!(failure instanceof CryptoKeyError)) console.error("[report-channels] couldn't decrypt", row.id);
      }
    }
    return { id: row.id, kind: row.kind, label: row.label, recipients: row.recipients, secret };
  });
}

export async function addChannel(
  supabase: SupabaseClient,
  workspaceId: string,
  values: { kind: DeliveryKind; label: string; recipients?: string[]; secret?: string },
): Promise<ReportChannel> {
  const { count, error: countError } = await supabase.from("report_channels").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId);
  if (countError) throw new ChannelError(isMissingSchema(countError) ? MIGRATION : `Couldn't save: ${countError.message}`);
  if ((count ?? 0) >= MAX_CHANNELS) throw new ChannelError(`You can send the summary to up to ${MAX_CHANNELS} places. Remove one first.`);

  const { data, error } = await supabase
    .from("report_channels")
    .insert({
      workspace_id: workspaceId,
      kind: values.kind,
      label: values.label.slice(0, 200),
      recipients: values.kind === "email" ? values.recipients ?? [] : null,
      secret_ciphertext: values.kind === "email" ? null : encrypt(values.secret ?? ""),
    })
    .select("id, kind, label, recipients, created_at")
    .single();
  if (error) throw new ChannelError(isMissingSchema(error) ? MIGRATION : `Couldn't save: ${error.message}`);
  return toChannel(data as Row);
}

export async function removeChannel(supabase: SupabaseClient, workspaceId: string, id: string): Promise<void> {
  const { error } = await supabase.from("report_channels").delete().eq("workspace_id", workspaceId).eq("id", id);
  if (error) throw new ChannelError(`Couldn't remove it: ${error.message}`);
}
