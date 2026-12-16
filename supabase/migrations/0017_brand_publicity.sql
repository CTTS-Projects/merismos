-- Brand kit (colours, fonts, logo, tone of voice), publicity (press releases,
-- a public media kit page, journalists to pitch) and "make one like this" on
-- Content. Safe to run more than once.

alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies', 'agent', 'ai_fixes', 'landing_page', 'follow_ups', 'competitor_ads', 'video_scripts', 'voiceover', 'seo_pages', 'content_like', 'brand_voice', 'press_release', 'media_list'));

-- 1. One brand kit per business.
create table if not exists public.brand_kits (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  -- {"primary": "#b5321e", "accent": "#1f6feb", "dark": "#111111", "light": "#ffffff"}
  colours jsonb not null default '{}' check (jsonb_typeof(colours) = 'object'),
  -- {"heading": "Inter", "body": "Inter"}
  fonts jsonb not null default '{}' check (jsonb_typeof(fonts) = 'object'),
  -- The logo itself, small enough to keep in the row: no file storage needed.
  logo text check (logo is null or (length(logo) <= 420000 and logo ~ '^data:image/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$')),
  logo_source text check (logo_source is null or logo_source in ('website', 'upload', 'made')),
  -- {"summary": "...", "traits": [...], "use": [...], "avoid": [...], "examples": [...]}
  voice jsonb not null default '{}' check (jsonb_typeof(voice) = 'object' and length(voice::text) <= 8000),
  source_url text check (source_url is null or length(source_url) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.brand_kits enable row level security;

drop policy if exists "brand_kits_member_select" on public.brand_kits;
create policy "brand_kits_member_select" on public.brand_kits for select to authenticated
  using (public.is_member(workspace_id));
drop policy if exists "brand_kits_member_insert" on public.brand_kits;
create policy "brand_kits_member_insert" on public.brand_kits for insert to authenticated
  with check (public.is_member(workspace_id));
drop policy if exists "brand_kits_member_update" on public.brand_kits;
create policy "brand_kits_member_update" on public.brand_kits for update to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
drop policy if exists "brand_kits_member_delete" on public.brand_kits;
create policy "brand_kits_member_delete" on public.brand_kits for delete to authenticated
  using (public.is_member(workspace_id));

grant select, insert, update, delete on public.brand_kits to authenticated;

-- 2. One media kit page per business, at merismos.io/m/<slug> once published.
create table if not exists public.media_kits (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$'),
  published boolean not null default false,
  -- What the page shows: one-liner, about, facts, founder, contact, links, press release.
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object' and length(content::text) <= 30000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.media_kits enable row level security;

drop policy if exists "media_kits_member_select" on public.media_kits;
create policy "media_kits_member_select" on public.media_kits for select to authenticated
  using (public.is_member(workspace_id));
drop policy if exists "media_kits_member_insert" on public.media_kits;
create policy "media_kits_member_insert" on public.media_kits for insert to authenticated
  with check (public.is_member(workspace_id));
drop policy if exists "media_kits_member_update" on public.media_kits;
create policy "media_kits_member_update" on public.media_kits for update to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
drop policy if exists "media_kits_member_delete" on public.media_kits;
create policy "media_kits_member_delete" on public.media_kits for delete to authenticated
  using (public.is_member(workspace_id));

grant select, insert, update, delete on public.media_kits to authenticated;

-- 3. A published media kit, as visitors see it: the page's content plus the
-- business's logo and colours. Nothing else from the workspace.
create or replace function public.media_kit_public(p_slug text)
returns table (slug text, business text, content jsonb, logo text, colours jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.slug, w.name, m.content, b.logo, coalesce(b.colours, '{}'::jsonb), m.updated_at
  from public.media_kits m
  join public.workspaces w on w.id = m.workspace_id
  left join public.brand_kits b on b.workspace_id = m.workspace_id
  where m.slug = lower(p_slug) and m.published;
$$;

-- 4. The logo and colours for a live landing page.
create or replace function public.landing_brand(p_slug text)
returns table (logo text, colours jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select b.logo, b.colours
  from public.landing_pages p
  join public.brand_kits b on b.workspace_id = p.workspace_id
  where p.slug = lower(p_slug) and p.status = 'live';
$$;

revoke execute on function public.media_kit_public(text) from public;
revoke execute on function public.landing_brand(text) from public;
grant execute on function public.media_kit_public(text) to anon, authenticated;
grant execute on function public.landing_brand(text) to anon, authenticated;
