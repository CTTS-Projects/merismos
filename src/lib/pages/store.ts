import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingSchema } from "@/lib/data/viewer";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emailReady, escapeHtml, sendEmail } from "@/lib/delivery/email";
import { siteUrl } from "@/lib/site";
import { LIMITS, makeSlug, sourceLabel, type LandingVersion, type PageStatus, type VersionKey, type VersionStats } from "./rules.ts";

/** Landing pages as the owner sees them: the page, its numbers and its leads. */

export type PageRecord = {
  id: string;
  slug: string;
  name: string;
  status: PageStatus;
  versions: LandingVersion[];
  winner: VersionKey | null;
  askCompany: boolean;
  askMessage: boolean;
  privacyUrl: string | null;
  notify: boolean;
  createdAt: string;
  publishedAt: string | null;
};

export type PageSummary = PageRecord & { stats: Record<VersionKey, VersionStats> };

export type LeadRecord = {
  id: string;
  createdAt: string;
  version: VersionKey | null;
  email: string;
  name: string | null;
  company: string | null;
  message: string | null;
  source: string;
  /** Where they are in the follow-up emails, in a few words; null when they're not in them. */
  followUp: string | null;
  canStop: boolean;
  customer: boolean;
};

function followUpWords(row: { flow_group: string | null; flow_step: number; flow_stopped: string | null; unsubscribed_at: string | null; customer_at: string | null }): { words: string | null; canStop: boolean } {
  if (row.unsubscribed_at) return { words: "Unsubscribed", canStop: false };
  if (row.flow_group === "holdout") return { words: "Gets no follow-ups (the 1 in 10)", canStop: false };
  if (row.flow_group !== "emails") return { words: null, canStop: false };
  const sent = `${row.flow_step} follow-up${row.flow_step === 1 ? "" : "s"} sent`;
  if (row.customer_at) return { words: `${sent}, then became a customer`, canStop: false };
  if (row.flow_stopped === "owner") return { words: `${sent}, then stopped by you`, canStop: false };
  if (row.flow_stopped === "done") return { words: `All ${row.flow_step} follow-ups sent`, canStop: false };
  return { words: `${sent} so far`, canStop: true };
}

const PAGE_COLUMNS = "id, slug, name, status, versions, winner, ask_company, ask_message, privacy_url, notify, created_at, published_at";

type PageRow = {
  id: string;
  slug: string;
  name: string;
  status: PageStatus;
  versions: LandingVersion[];
  winner: VersionKey | null;
  ask_company: boolean;
  ask_message: boolean;
  privacy_url: string | null;
  notify: boolean;
  created_at: string;
  published_at: string | null;
};

function toRecord(row: PageRow): PageRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    versions: Array.isArray(row.versions) ? row.versions : [],
    winner: row.winner,
    askCompany: row.ask_company,
    askMessage: row.ask_message,
    privacyUrl: row.privacy_url,
    notify: row.notify,
    createdAt: row.created_at,
    publishedAt: row.published_at,
  };
}

function emptyStats(): Record<VersionKey, VersionStats> {
  return { a: { views: 0, leads: 0 }, b: { views: 0, leads: 0 } };
}

/** All the business's pages, newest first, with views and leads per version. Null before migration 0011. */
export async function listPages(supabase: SupabaseClient, workspaceId: string): Promise<PageSummary[] | null> {
  const [pages, stats] = await Promise.all([
    supabase.from("landing_pages").select(PAGE_COLUMNS).eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(100),
    supabase.from("landing_stats").select("page_id, version, views, leads").eq("workspace_id", workspaceId).limit(5000),
  ]);
  if (pages.error) return null;
  const totals = new Map<string, Record<VersionKey, VersionStats>>();
  for (const row of (stats.data ?? []) as { page_id: string; version: VersionKey; views: number; leads: number }[]) {
    const entry = totals.get(row.page_id) ?? emptyStats();
    entry[row.version].views += row.views;
    entry[row.version].leads += row.leads;
    totals.set(row.page_id, entry);
  }
  return ((pages.data ?? []) as PageRow[]).map((row) => ({ ...toRecord(row), stats: totals.get(row.id) ?? emptyStats() }));
}

/** One page with its numbers and newest leads, or null when it isn't this business's. */
export async function getPage(supabase: SupabaseClient, workspaceId: string, id: string): Promise<{ page: PageSummary; leads: LeadRecord[]; leadCount: number } | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [page, stats, leads] = await Promise.all([
    supabase.from("landing_pages").select(PAGE_COLUMNS).eq("workspace_id", workspaceId).eq("id", id).maybeSingle(),
    supabase.from("landing_stats").select("version, views, leads").eq("page_id", id).limit(2000),
    supabase.from("leads").select("id, created_at, version, email, name, company, message, source, flow_group, flow_step, flow_stopped, unsubscribed_at, customer_at", { count: "exact" }).eq("workspace_id", workspaceId).eq("page_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  if (page.error || !page.data) return null;
  const totals = emptyStats();
  for (const row of (stats.data ?? []) as { version: VersionKey; views: number; leads: number }[]) {
    totals[row.version].views += row.views;
    totals[row.version].leads += row.leads;
  }
  return {
    page: { ...toRecord(page.data as PageRow), stats: totals },
    leads: ((leads.data ?? []) as { id: string; created_at: string; version: VersionKey | null; email: string; name: string | null; company: string | null; message: string | null; source: Record<string, string>; flow_group: string | null; flow_step: number; flow_stopped: string | null; unsubscribed_at: string | null; customer_at: string | null }[]).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      version: row.version,
      email: row.email,
      name: row.name,
      company: row.company,
      message: row.message,
      source: sourceLabel(row.source ?? {}),
      followUp: followUpWords(row).words,
      canStop: followUpWords(row).canStop,
      customer: Boolean(row.customer_at),
    })),
    leadCount: leads.count ?? 0,
  };
}

const MIGRATION = "The database needs updating first: migration 0011 runs on the next deploy.";

/** A new draft, saved, with a unique address. Used by the AI writer and "Start from a blank page". */
export async function insertDraft(
  supabase: SupabaseClient,
  workspaceId: string,
  page: { name: string; versions: LandingVersion[] },
): Promise<{ id: string } | { error: string }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = makeSlug(page.name, randomBytes(4).toString("base64url").replace(/[^a-z0-9]/gi, "").slice(0, 4) || "page");
    const { data, error } = await supabase
      .from("landing_pages")
      .insert({ workspace_id: workspaceId, slug, name: page.name.slice(0, LIMITS.name), versions: page.versions })
      .select("id")
      .single();
    if (!error && data) return { id: data.id as string };
    if (isMissingSchema(error)) return { error: MIGRATION };
    if (error?.code !== "23505") return { error: "Couldn't save the page. Try again." };
  }
  return { error: "Couldn't find a free address for the page. Try again." };
}

export function publicUrl(slug: string): string {
  return `${siteUrl()}/p/${slug}`;
}

/**
 * Tells the business's owners about a new lead. Runs on the server after a
 * visitor's form is saved: the secret-key client only looks up the page by
 * its address and the owners' emails, and nothing it reads goes back to the
 * visitor. Skipped quietly when email or the secret key isn't set up.
 */
export async function notifyOwners(slug: string, lead: { email: string; name: string | null; company: string | null; message: string | null; source: Record<string, string> }): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin || !emailReady()) return;
  const { data: page } = await admin.from("landing_pages").select("id, workspace_id, name, notify").eq("slug", slug).maybeSingle();
  if (!page?.notify) return;
  const { data: owners } = await admin.from("workspace_members").select("user_id").eq("workspace_id", page.workspace_id).eq("role", "owner").limit(5);
  const emails: string[] = [];
  for (const owner of owners ?? []) {
    const { data } = await admin.auth.admin.getUserById(owner.user_id as string);
    if (data.user?.email) emails.push(data.user.email);
  }
  if (emails.length === 0) return;
  const link = `${siteUrl()}/pages/${page.id}`;
  const rows: [string, string | null][] = [["Email", lead.email], ["Name", lead.name], ["Company", lead.company], ["Message", lead.message], ["From", sourceLabel(lead.source)]];
  const shown = rows.filter((row): row is [string, string] => Boolean(row[1]));
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
<p>Someone left their details on <strong>${escapeHtml(page.name as string)}</strong>.</p>
<table style="border-collapse:collapse">${shown.map(([label, value]) => `<tr><td style="padding:4px 16px 4px 0;color:#666;vertical-align:top">${label}</td><td style="padding:4px 0;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`).join("")}</table>
<p><a href="${link}" style="display:inline-block;background:#b5321e;color:#fff;padding:10px 16px;text-decoration:none">See all leads</a></p>
<p style="color:#666;font-size:13px">Reply to them directly: they asked to hear from you.</p></div>`;
  const text = `Someone left their details on ${page.name}.\n\n${shown.map(([label, value]) => `${label}: ${value}`).join("\n")}\n\nSee all leads: ${link}`;
  await sendEmail({ to: emails, subject: `New lead: ${(lead.name ?? lead.email).replace(/[\r\n]+/g, " ").slice(0, 120)}`, html, text });
}
