-- SEO pages: one page per row of the owner's data, checked before and after
-- writing, then watched in Google Search Console for 60 days once published.
-- Safe to run more than once.

alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies', 'agent', 'ai_fixes', 'landing_page', 'follow_ups', 'competitor_ads', 'video_scripts', 'voiceover', 'seo_pages'));

alter table public.connections drop constraint if exists connections_platform_check;
alter table public.connections
  add constraint connections_platform_check
  check (platform in ('meta', 'google', 'linkedin', 'tiktok', 'x', 'microsoft', 'hubspot', 'instantly', 'apollo', 'calcom', 'search_console'));

create table if not exists public.seo_sets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  pattern text not null check (length(pattern) between 3 and 120),
  columns jsonb not null default '[]' check (jsonb_typeof(columns) = 'array' and jsonb_array_length(columns) <= 15),
  rows jsonb not null default '[]' check (jsonb_typeof(rows) = 'array' and jsonb_array_length(rows) <= 100),
  -- Where the pages will live on the owner's own website, e.g. https://www.example.com/for/
  base_url text check (base_url is null or (length(base_url) <= 300 and base_url ~ '^https://')),
  -- The Search Console property that covers base_url, from the connection's list.
  site_url text check (site_url is null or length(site_url) <= 300),
  published_at timestamptz,
  watched_at timestamptz,
  watch_problem text check (watch_problem is null or length(watch_problem) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists seo_sets_workspace_idx on public.seo_sets (workspace_id, created_at desc);
create index if not exists seo_sets_watch_idx on public.seo_sets (published_at) where published_at is not null;

create table if not exists public.seo_pages (
  set_id uuid not null references public.seo_sets (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,78}[a-z0-9]$'),
  row_key text not null check (length(row_key) between 1 and 400),
  content jsonb not null check (jsonb_typeof(content) = 'object' and length(content::text) <= 30000),
  status text not null default 'draft' check (status in ('draft', 'approved', 'blocked')),
  problem text check (problem is null or length(problem) <= 300),
  impressions integer not null default 0 check (impressions >= 0),
  clicks integer not null default 0 check (clicks >= 0),
  position numeric(6, 2),
  first_seen date,
  last_seen date,
  updated_at timestamptz not null default now(),
  primary key (set_id, slug)
);
create index if not exists seo_pages_workspace_idx on public.seo_pages (workspace_id);

alter table public.seo_sets enable row level security;
alter table public.seo_pages enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'seo_sets' and policyname = 'members read seo_sets') then
    create policy "members read seo_sets" on public.seo_sets for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_sets' and policyname = 'members insert seo_sets') then
    create policy "members insert seo_sets" on public.seo_sets for insert to authenticated with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_sets' and policyname = 'members update seo_sets') then
    create policy "members update seo_sets" on public.seo_sets for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_sets' and policyname = 'members delete seo_sets') then
    create policy "members delete seo_sets" on public.seo_sets for delete to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_pages' and policyname = 'members read seo_pages') then
    create policy "members read seo_pages" on public.seo_pages for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_pages' and policyname = 'members insert seo_pages') then
    -- A page can only go into a set of the same business.
    create policy "members insert seo_pages" on public.seo_pages for insert to authenticated
      with check (public.is_member(workspace_id) and exists (select 1 from public.seo_sets s where s.id = set_id and s.workspace_id = seo_pages.workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_pages' and policyname = 'members update seo_pages') then
    create policy "members update seo_pages" on public.seo_pages for update to authenticated
      using (public.is_member(workspace_id))
      with check (public.is_member(workspace_id) and exists (select 1 from public.seo_sets s where s.id = set_id and s.workspace_id = seo_pages.workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'seo_pages' and policyname = 'members delete seo_pages') then
    create policy "members delete seo_pages" on public.seo_pages for delete to authenticated using (public.is_member(workspace_id));
  end if;
end $$;

grant select, insert, update, delete on public.seo_sets to authenticated;
grant select, insert, update, delete on public.seo_pages to authenticated;
