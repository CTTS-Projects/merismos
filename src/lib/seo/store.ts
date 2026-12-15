import type { SupabaseClient } from "@supabase/supabase-js";
import type { SeoContent, SeoRow } from "./rules";

export type SeoSet = {
  id: string;
  name: string;
  pattern: string;
  columns: string[];
  rows: SeoRow[];
  baseUrl: string | null;
  siteUrl: string | null;
  publishedAt: string | null;
  watchedAt: string | null;
  watchProblem: string | null;
  createdAt: string;
};

export type SeoPage = {
  slug: string;
  rowKey: string;
  content: SeoContent;
  status: "draft" | "approved" | "blocked";
  problem: string | null;
  impressions: number;
  clicks: number;
  position: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
};

type SetRow = { id: string; name: string; pattern: string; columns: string[]; rows: SeoRow[]; base_url: string | null; site_url: string | null; published_at: string | null; watched_at: string | null; watch_problem: string | null; created_at: string };
type PageRow = { slug: string; row_key: string; content: SeoContent; status: SeoPage["status"]; problem: string | null; impressions: number; clicks: number; position: number | string | null; first_seen: string | null; last_seen: string | null };

export const toSet = (row: SetRow): SeoSet => ({
  id: row.id,
  name: row.name,
  pattern: row.pattern,
  columns: row.columns ?? [],
  rows: row.rows ?? [],
  baseUrl: row.base_url,
  siteUrl: row.site_url,
  publishedAt: row.published_at,
  watchedAt: row.watched_at,
  watchProblem: row.watch_problem,
  createdAt: row.created_at,
});

export const toPage = (row: PageRow): SeoPage => ({
  slug: row.slug,
  rowKey: row.row_key,
  content: row.content,
  status: row.status,
  problem: row.problem,
  impressions: row.impressions,
  clicks: row.clicks,
  position: row.position === null ? null : Number(row.position),
  firstSeen: row.first_seen,
  lastSeen: row.last_seen,
});

/** Null when the tables don't exist yet (migration 0016 not run). */
export async function listSeoSets(supabase: SupabaseClient, workspaceId: string): Promise<(SeoSet & { counts: Record<SeoPage["status"], number> })[] | null> {
  const { data, error } = await supabase.from("seo_sets").select("*").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(50);
  if (error) return null;
  const { data: pages } = await supabase.from("seo_pages").select("set_id, status").eq("workspace_id", workspaceId).limit(5000);
  return (data as SetRow[]).map((row) => {
    const counts = { draft: 0, approved: 0, blocked: 0 };
    for (const page of (pages ?? []) as { set_id: string; status: SeoPage["status"] }[]) if (page.set_id === row.id) counts[page.status]++;
    return { ...toSet(row), counts };
  });
}

export async function getSeoSet(supabase: SupabaseClient, workspaceId: string, id: string): Promise<{ set: SeoSet; pages: SeoPage[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from("seo_sets").select("*").eq("workspace_id", workspaceId).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const { data: pages } = await supabase.from("seo_pages").select("*").eq("set_id", id).eq("workspace_id", workspaceId).order("slug").limit(200);
  return { set: toSet(data as SetRow), pages: ((pages ?? []) as PageRow[]).map(toPage) };
}
