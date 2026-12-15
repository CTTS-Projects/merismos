import type { SupabaseClient } from "@supabase/supabase-js";
import { googleAccessToken } from "@/lib/ads/google-auth";
import { GoogleAdsError } from "@/lib/ads/google";
import { getConnection, markExpired, type Connection } from "@/lib/data/connections";
import { stillWatching, summariseWatch, watchFilter, watchRange, type WatchRow } from "./rules.ts";

/**
 * Google Search Console, read-only: which properties the person can see, and
 * how the set's pages do in Google search for 60 days after they go live.
 */

export const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const API = "https://www.googleapis.com/webmasters/v3";

export class SearchConsoleError extends Error {
  readonly expired: boolean;
  constructor(message: string, expired = false) {
    super(message);
    this.expired = expired;
  }
}

async function call<T>(access: string, path: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${access}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
  } catch {
    throw new SearchConsoleError("Couldn't reach Google Search Console. Try again in a minute.");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: { message?: string; status?: string } };
  if (!response.ok) {
    if (response.status === 401) throw new SearchConsoleError("The Search Console connection has expired. Connect it again.", true);
    if (response.status === 403) {
      const message = data.error?.message ?? "";
      if (/has not been used|is disabled|SERVICE_DISABLED/i.test(message) || data.error?.status === "PERMISSION_DENIED" && /API/.test(message)) {
        throw new SearchConsoleError("Turn on the Google Search Console API in the Google Cloud project that holds GOOGLE_ADS_CLIENT_ID, then try again.");
      }
      throw new SearchConsoleError("This Google login can't see that Search Console property. Pick another, or ask its owner to add you.");
    }
    if (response.status === 429) throw new SearchConsoleError("Search Console is busy. Merismos tries again tomorrow.");
    throw new SearchConsoleError(`Search Console said: ${(data.error?.message ?? `status ${response.status}`).slice(0, 160)}`);
  }
  return data;
}

/** The properties this login can read, as the connection's account list. */
export async function listSites(access: string): Promise<Connection["accounts"]> {
  const data = await call<{ siteEntry?: { siteUrl?: string; permissionLevel?: string }[] }>(access, "/sites");
  return (data.siteEntry ?? [])
    .filter((entry): entry is { siteUrl: string; permissionLevel?: string } => typeof entry.siteUrl === "string")
    .map((entry) => ({ id: entry.siteUrl, name: entry.siteUrl.replace(/^sc-domain:/, "").replace(/^https?:\/\//, "").replace(/\/$/, ""), currency: "", active: entry.permissionLevel !== "siteUnverifiedUser" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

type WatchedSet = { id: string; base_url: string; site_url: string; published_at: string };

/**
 * Updates every page in one set from Search Console. Uses whichever client
 * it's given: the owner's (Check now) or the admin one (the daily job).
 */
export async function watchSet(client: SupabaseClient, workspaceId: string, set: WatchedSet, now = new Date()): Promise<{ pages: number }> {
  const saved = await getConnection(client, workspaceId, "search_console");
  if (!saved.connection) throw new SearchConsoleError("Connect Google Search Console first.");
  if (saved.connection.status === "expired") throw new SearchConsoleError("The Search Console connection has expired. Connect it again.", true);
  let access: string;
  try {
    access = await googleAccessToken(client, workspaceId, { token: saved.token, tokenExpiresAt: saved.connection.tokenExpiresAt }, "search_console");
  } catch (error) {
    if (error instanceof GoogleAdsError) throw new SearchConsoleError(error.expired ? "The Search Console connection has expired. Connect it again." : error.message, error.expired);
    throw error;
  }

  const { data: pageRows } = await client.from("seo_pages").select("slug").eq("set_id", set.id).eq("workspace_id", workspaceId).eq("status", "approved");
  const slugs = ((pageRows ?? []) as { slug: string }[]).map((row) => row.slug);
  let rows: WatchRow[] = [];
  try {
    const data = await call<{ rows?: WatchRow[] }>(access, `/sites/${encodeURIComponent(set.site_url)}/searchAnalytics/query`, {
      ...watchRange(set.published_at, now),
      dimensions: ["page", "date"],
      dimensionFilterGroups: [{ groupType: "and", filters: [{ dimension: "page", operator: "contains", expression: watchFilter(set.base_url) }] }],
      rowLimit: 25000,
      dataState: "all",
      type: "web",
    });
    rows = (data.rows ?? []).filter((row) => Array.isArray(row.keys));
  } catch (error) {
    if (error instanceof SearchConsoleError && error.expired) await markExpired(client, workspaceId, "search_console");
    await client.from("seo_sets").update({ watch_problem: error instanceof Error ? error.message.slice(0, 300) : "Checking failed.", watched_at: now.toISOString() }).eq("id", set.id).eq("workspace_id", workspaceId);
    throw error;
  }

  const watch = summariseWatch(rows, set.base_url, slugs);
  for (const slug of slugs) {
    const item = watch[slug];
    await client
      .from("seo_pages")
      .update({ impressions: item?.impressions ?? 0, clicks: item?.clicks ?? 0, position: item?.position ?? null, first_seen: item?.firstSeen ?? null, last_seen: item?.lastSeen ?? null, updated_at: now.toISOString() })
      .eq("set_id", set.id)
      .eq("workspace_id", workspaceId)
      .eq("slug", slug);
  }
  await client.from("seo_sets").update({ watched_at: now.toISOString(), watch_problem: null }).eq("id", set.id).eq("workspace_id", workspaceId);
  return { pages: slugs.length };
}

/** The daily job: every published set still inside its 60 days. */
export async function runSeoWatch(admin: SupabaseClient, deadline: number): Promise<{ checked: number; failed: number; skipped?: string }> {
  const since = new Date(Date.now() - 63 * 86_400_000).toISOString();
  const { data, error } = await admin
    .from("seo_sets")
    .select("id, workspace_id, base_url, site_url, published_at")
    .not("published_at", "is", null)
    .not("base_url", "is", null)
    .not("site_url", "is", null)
    .gte("published_at", since)
    .limit(500);
  if (error) return { checked: 0, failed: 0, skipped: "seo tables not ready" };
  let checked = 0;
  let failed = 0;
  for (const set of (data ?? []) as (WatchedSet & { workspace_id: string })[]) {
    if (Date.now() > deadline) break;
    if (!stillWatching(set.published_at, new Date())) continue;
    try {
      await watchSet(admin, set.workspace_id, set);
      checked++;
    } catch (failure) {
      failed++;
      if (!(failure instanceof SearchConsoleError)) console.error("[seo-watch]", set.id, failure);
    }
  }
  return { checked, failed };
}
