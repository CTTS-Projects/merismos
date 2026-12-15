import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingSchema } from "@/lib/data/viewer";
import { DB_UPDATE_NEEDED } from "@/lib/db-update";
import type { CampaignStatus, EmailFacts, Meeting, OutreachCampaign, OutreachDraft, OutreachEmail, OutreachSettings, Prospect, SortedReply } from "@/lib/outreach/types";

/** Outreach settings and campaigns, per workspace. */

export class OutreachStoreError extends Error {}

const EMPTY_SETTINGS: OutreachSettings = { senderName: "", postalAddress: "", bookingLink: "", doNotEmail: [] };

function fail(error: { message: string; code?: string }, action: string): never {
  // A missing table or a kind the database doesn't accept yet means migration 0006 hasn't run.
  if (isMissingSchema(error) || error.code === "23514") throw new OutreachStoreError(DB_UPDATE_NEEDED);
  throw new OutreachStoreError(`Couldn't ${action}: ${error.message}`);
}

type SettingsRow = { sender_name: string; postal_address: string; booking_link: string; do_not_email: string[] };

export async function getSettings(supabase: SupabaseClient, workspaceId: string): Promise<{ settings: OutreachSettings; setupNeeded: boolean }> {
  const { data, error } = await supabase.from("outreach_settings").select("sender_name, postal_address, booking_link, do_not_email").eq("workspace_id", workspaceId).maybeSingle();
  if (error) {
    if (isMissingSchema(error)) return { settings: EMPTY_SETTINGS, setupNeeded: true };
    fail(error, "load your outreach settings");
  }
  if (!data) return { settings: EMPTY_SETTINGS, setupNeeded: false };
  const row = data as SettingsRow;
  return { settings: { senderName: row.sender_name, postalAddress: row.postal_address, bookingLink: row.booking_link, doNotEmail: row.do_not_email ?? [] }, setupNeeded: false };
}

export async function saveSettings(supabase: SupabaseClient, workspaceId: string, values: Partial<OutreachSettings>): Promise<void> {
  const row: Record<string, unknown> = { workspace_id: workspaceId, updated_at: new Date().toISOString() };
  if (values.senderName !== undefined) row.sender_name = values.senderName;
  if (values.postalAddress !== undefined) row.postal_address = values.postalAddress;
  if (values.bookingLink !== undefined) row.booking_link = values.bookingLink;
  if (values.doNotEmail !== undefined) row.do_not_email = values.doNotEmail;
  const { error } = await supabase.from("outreach_settings").upsert(row, { onConflict: "workspace_id" });
  if (error) fail(error, "save your outreach settings");
}

type CampaignRow = {
  id: string;
  name: string;
  status: CampaignStatus;
  instantly_campaign_id: string | null;
  people: Prospect[];
  people_count: number;
  emails: OutreachEmail[];
  facts: Partial<EmailFacts>;
  senders: string[];
  daily_limit: number | null;
  timezone: string | null;
  replies: Record<string, SortedReply>;
  error: string | null;
  created_at: string;
  started_at: string | null;
  replies_checked_at: string | null;
  meetings: Meeting[] | null;
  lead_hashes: string[] | null;
};

const COLUMNS = "id, name, status, instantly_campaign_id, people_count, emails, facts, senders, daily_limit, timezone, replies, error, created_at, started_at, replies_checked_at, meetings, lead_hashes";

function toCampaign(row: Omit<CampaignRow, "people">): OutreachCampaign {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    instantlyId: row.instantly_campaign_id,
    peopleCount: row.people_count,
    senders: row.senders ?? [],
    dailyLimit: row.daily_limit,
    timezone: row.timezone,
    emails: row.emails ?? [],
    error: row.error,
    createdAt: row.created_at,
    startedAt: row.started_at,
    stats: null,
    replies: Object.values(row.replies ?? {}).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    meetings: row.meetings ?? [],
  };
}

/** Campaigns that have started (newest first) and the one being prepared, if any. */
export async function loadOutreach(supabase: SupabaseClient, workspaceId: string): Promise<{ campaigns: OutreachCampaign[]; draft: OutreachDraft | null; setupNeeded: boolean }> {
  const { data, error } = await supabase.from("outreach_campaigns").select(`${COLUMNS}, people`).eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(30);
  if (error) {
    if (isMissingSchema(error)) return { campaigns: [], draft: null, setupNeeded: true };
    fail(error, "load your campaigns");
  }
  const rows = (data ?? []) as CampaignRow[];
  const draftRow = rows.find((row) => row.status === "draft");
  const draft: OutreachDraft | null = draftRow
    ? { id: draftRow.id, name: draftRow.name, people: draftRow.people ?? [], emails: draftRow.emails ?? [], facts: { claimsUsed: draftRow.facts?.claimsUsed ?? [], unapproved: draftRow.facts?.unapproved ?? [] } }
    : null;
  return { campaigns: rows.filter((row) => row.status !== "draft").map(toCampaign), draft, setupNeeded: false };
}

/** Saves what's being prepared, so nothing is lost on reload (Apollo emails cost credits). */
export async function saveDraft(supabase: SupabaseClient, workspaceId: string, draft: OutreachDraft): Promise<string> {
  const values = { name: draft.name, people: draft.people, people_count: draft.people.length, emails: draft.emails, facts: draft.facts, updated_at: new Date().toISOString() };
  if (draft.id) {
    const { data, error } = await supabase.from("outreach_campaigns").update(values).eq("workspace_id", workspaceId).eq("id", draft.id).eq("status", "draft").select("id").maybeSingle();
    if (error) fail(error, "save the campaign");
    if (data) return data.id as string;
  }
  const { data, error } = await supabase.from("outreach_campaigns").insert({ workspace_id: workspaceId, status: "draft", ...values }).select("id").single();
  if (error) fail(error, "save the campaign");
  return data.id as string;
}

export type StoredCampaign = OutreachCampaign & { people: Prospect[]; repliesById: Record<string, SortedReply>; repliesCheckedAt: string | null; leadHashes: string[] };

function toStored(row: CampaignRow): StoredCampaign {
  return { ...toCampaign(row), people: row.people ?? [], repliesById: row.replies ?? {}, repliesCheckedAt: row.replies_checked_at, leadHashes: row.lead_hashes ?? [] };
}

export async function getCampaign(supabase: SupabaseClient, workspaceId: string, id: string): Promise<StoredCampaign | null> {
  const { data, error } = await supabase.from("outreach_campaigns").select(`${COLUMNS}, people`).eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error) fail(error, "load the campaign");
  if (!data) return null;
  return toStored(data as CampaignRow);
}

/** Campaigns that have started and may still get replies: the agent's work list. */
export async function activeCampaigns(supabase: SupabaseClient, workspaceId: string, sinceDays = 60): Promise<StoredCampaign[]> {
  const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("outreach_campaigns")
    .select(`${COLUMNS}, people`)
    .eq("workspace_id", workspaceId)
    .in("status", ["sending", "paused", "finished"])
    .not("instantly_campaign_id", "is", null)
    .gte("started_at", since)
    .order("started_at", { ascending: false })
    .limit(20);
  if (error) fail(error, "load your campaigns");
  return ((data ?? []) as CampaignRow[]).map(toStored);
}

export async function updateCampaign(
  supabase: SupabaseClient,
  workspaceId: string,
  id: string,
  values: Partial<{ status: CampaignStatus; instantlyId: string; people: Prospect[]; peopleCount: number; emails: OutreachEmail[]; senders: string[]; dailyLimit: number; timezone: string; name: string; replies: Record<string, SortedReply>; error: string | null; startedAt: string; repliesCheckedAt: string; meetings: Meeting[]; leadHashes: string[] }>,
): Promise<void> {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const map: Record<string, string> = { instantlyId: "instantly_campaign_id", peopleCount: "people_count", dailyLimit: "daily_limit", startedAt: "started_at", repliesCheckedAt: "replies_checked_at", leadHashes: "lead_hashes" };
  for (const [key, value] of Object.entries(values)) if (value !== undefined) row[map[key] ?? key] = value;
  const { error } = await supabase.from("outreach_campaigns").update(row).eq("workspace_id", workspaceId).eq("id", id);
  if (error) fail(error, "update the campaign");
}

export async function deleteDraft(supabase: SupabaseClient, workspaceId: string, id: string): Promise<void> {
  const { error } = await supabase.from("outreach_campaigns").delete().eq("workspace_id", workspaceId).eq("id", id).eq("status", "draft");
  if (error) fail(error, "clear the campaign");
}
