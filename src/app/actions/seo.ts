"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, getConnection, removeConnection } from "@/lib/data/connections";
import { getViewer } from "@/lib/data/viewer";
import { cleanBaseUrl, readRows, SEO_LIMITS, siteFor } from "@/lib/seo/rules";
import { SearchConsoleError, watchSet } from "@/lib/seo/search-console";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** The owner's side of SEO pages: add the data, approve pages, publish, watch. */

export type SeoActionResult = { ok: true; message?: string } | { ok: false; error: string };
export type NewSetState = { error: string | null };

async function context() {
  const viewer = await getViewer();
  const supabase = await createSupabaseServerClient();
  if (viewer.mode !== "live" || !supabase || !viewer.workspace) return null;
  return { supabase, workspace: viewer.workspace };
}

const setId = z.string().uuid();

export async function createSeoSet(_: NewSetState, form: FormData): Promise<NewSetState> {
  const found = await context();
  if (!found) return { error: "Sign in first." };
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const pattern = String(form.get("pattern") ?? "").replace(/\s+/g, " ").trim();
  const table = String(form.get("table") ?? "");
  if (!name) return { error: "Give this set of pages a name." };
  if (pattern.length < 3 || pattern.length > SEO_LIMITS.pattern) return { error: `Write the page title pattern (up to ${SEO_LIMITS.pattern} characters).` };
  const read = readRows(table, pattern);
  if ("error" in read) return { error: read.error };
  const { data, error } = await found.supabase.from("seo_sets").insert({ workspace_id: found.workspace.id, name, pattern, columns: read.columns, rows: read.rows }).select("id").single();
  if (error || !data) return { error: error?.code === "42P01" ? "The database needs an update first (migration 0016)." : "Couldn't save it. Try again." };
  await audit(found.supabase, found.workspace.id, "seo.set_created", { setId: data.id, rows: read.rows.length });
  redirect(`/pages/seo/${data.id}`);
}

export async function deleteSeoSet(id: string, typedName: string): Promise<SeoActionResult> {
  const found = await context();
  if (!found || !setId.safeParse(id).success) return { ok: false, error: "Sign in first." };
  const { data: set } = await found.supabase.from("seo_sets").select("name").eq("id", id).eq("workspace_id", found.workspace.id).maybeSingle();
  if (!set) return { ok: false, error: "That set isn't in this business." };
  if (typedName.trim() !== set.name) return { ok: false, error: "Type the set's name exactly to remove it." };
  const { error } = await found.supabase.from("seo_sets").delete().eq("id", id).eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't remove it. Try again." };
  await audit(found.supabase, found.workspace.id, "seo.set_deleted", { setId: id, name: set.name });
  revalidatePath("/pages/seo");
  redirect("/pages/seo");
}

/** Approve or un-approve pages. Blocked pages can't be approved: write them again. */
export async function setSeoPagesStatus(id: string, slugs: string[] | "all-drafts", status: "draft" | "approved"): Promise<SeoActionResult> {
  const found = await context();
  if (!found || !setId.safeParse(id).success) return { ok: false, error: "Sign in first." };
  let query = found.supabase.from("seo_pages").update({ status, updated_at: new Date().toISOString() }).eq("set_id", id).eq("workspace_id", found.workspace.id).neq("status", "blocked");
  if (slugs === "all-drafts") query = query.eq("status", "draft");
  else {
    const list = z.array(z.string().regex(/^[a-z0-9-]{2,80}$/)).max(100).safeParse(slugs);
    if (!list.success || list.data.length === 0) return { ok: false, error: "Pick a page." };
    query = query.in("slug", list.data);
  }
  const { data, error } = await query.select("slug");
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  await audit(found.supabase, found.workspace.id, status === "approved" ? "seo.pages_approved" : "seo.pages_unapproved", { setId: id, pages: data?.length ?? 0 });
  revalidatePath(`/pages/seo/${id}`);
  return { ok: true, message: `${data?.length ?? 0} page${data?.length === 1 ? "" : "s"} ${status === "approved" ? "approved" : "back to draft"}.` };
}

export async function saveSeoPublishing(id: string, input: { baseUrl: string; siteUrl: string | null }): Promise<SeoActionResult> {
  const found = await context();
  if (!found || !setId.safeParse(id).success) return { ok: false, error: "Sign in first." };
  const baseUrl = input.baseUrl.trim() ? cleanBaseUrl(input.baseUrl) : null;
  if (input.baseUrl.trim() && !baseUrl) return { ok: false, error: "Use the full https address of the folder the pages will live in, e.g. https://www.example.com/for/" };
  const connection = await getConnection(found.supabase, found.workspace.id, "search_console").catch(() => null);
  const sites = connection?.connection?.accounts ?? [];
  let siteUrl = input.siteUrl && sites.some((site) => site.id === input.siteUrl && site.active) ? input.siteUrl : null;
  if (!siteUrl && baseUrl) siteUrl = siteFor(baseUrl, sites);
  if (siteUrl && baseUrl && siteFor(baseUrl, sites.filter((site) => site.id === siteUrl)) === null) {
    return { ok: false, error: "That Search Console property doesn't cover this address. Pick the one for this website." };
  }
  const { error } = await found.supabase.from("seo_sets").update({ base_url: baseUrl, site_url: siteUrl, updated_at: new Date().toISOString() }).eq("id", id).eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  revalidatePath(`/pages/seo/${id}`);
  return { ok: true, message: "Saved." };
}

/** "They're live": starts the 60-day watch. Undo stops it. */
export async function setSeoPublished(id: string, live: boolean): Promise<SeoActionResult> {
  const found = await context();
  if (!found || !setId.safeParse(id).success) return { ok: false, error: "Sign in first." };
  if (live) {
    const { data: set } = await found.supabase.from("seo_sets").select("base_url").eq("id", id).eq("workspace_id", found.workspace.id).maybeSingle();
    if (!set?.base_url) return { ok: false, error: "Add the address the pages live at first." };
    const { count } = await found.supabase.from("seo_pages").select("slug", { count: "exact", head: true }).eq("set_id", id).eq("workspace_id", found.workspace.id).eq("status", "approved");
    if (!count) return { ok: false, error: "Approve at least one page first." };
  }
  const { error } = await found.supabase.from("seo_sets").update({ published_at: live ? new Date().toISOString() : null, watch_problem: null, updated_at: new Date().toISOString() }).eq("id", id).eq("workspace_id", found.workspace.id);
  if (error) return { ok: false, error: "Couldn't save that. Try again." };
  await audit(found.supabase, found.workspace.id, live ? "seo.published" : "seo.unpublished", { setId: id });
  revalidatePath(`/pages/seo/${id}`);
  return { ok: true, message: live ? "Merismos will watch them in Google for 60 days." : "Stopped watching." };
}

export async function checkSeoNow(id: string): Promise<SeoActionResult> {
  const found = await context();
  if (!found || !setId.safeParse(id).success) return { ok: false, error: "Sign in first." };
  const { data: set } = await found.supabase.from("seo_sets").select("id, base_url, site_url, published_at").eq("id", id).eq("workspace_id", found.workspace.id).maybeSingle();
  if (!set?.published_at || !set.base_url) return { ok: false, error: "Mark the pages as live first." };
  if (!set.site_url) return { ok: false, error: "Pick the Search Console property for this website first." };
  try {
    const { pages } = await watchSet(found.supabase, found.workspace.id, set as { id: string; base_url: string; site_url: string; published_at: string });
    revalidatePath(`/pages/seo/${id}`);
    return { ok: true, message: `Checked ${pages} page${pages === 1 ? "" : "s"}. Google's numbers run 2–3 days behind.` };
  } catch (error) {
    revalidatePath(`/pages/seo/${id}`);
    if (error instanceof SearchConsoleError) return { ok: false, error: error.message };
    console.error("[seo/check]", error);
    return { ok: false, error: "Checking failed. Try again." };
  }
}

export async function disconnectSearchConsole(): Promise<SeoActionResult> {
  const found = await context();
  if (!found) return { ok: false, error: "Sign in first." };
  await removeConnection(found.supabase, found.workspace.id, "search_console");
  await audit(found.supabase, found.workspace.id, "seo.search_console.disconnected", {});
  revalidatePath("/pages/seo", "layout");
  return { ok: true, message: "Disconnected." };
}
