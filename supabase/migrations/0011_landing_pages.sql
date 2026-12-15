-- Landing pages hosted by Merismos at /p/<slug>, with up to two versions for an
-- A/B test, a lead form, and daily counts per version. Visitors never touch the
-- tables directly: three narrow functions show a live page, count a view and
-- save a lead. Safe to run more than once.

-- 0. Writing a page with AI is counted like other runs.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies', 'agent', 'ai_fixes', 'landing_page'));

-- 1. The pages. Each version: { key: 'a'|'b', angle, headline, subhead, points[], cta, facts[] }.
create table if not exists public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  name text not null check (length(name) between 1 and 120),
  status text not null default 'draft' check (status in ('draft', 'live', 'paused')),
  versions jsonb not null default '[]' check (jsonb_typeof(versions) = 'array' and jsonb_array_length(versions) between 1 and 2),
  winner text check (winner in ('a', 'b')),
  ask_company boolean not null default false,
  ask_message boolean not null default true,
  privacy_url text check (privacy_url is null or (length(privacy_url) <= 500 and privacy_url ~ '^https://')),
  notify boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists landing_pages_workspace_idx on public.landing_pages (workspace_id, created_at desc);

-- 2. Views and leads per version per day. No visitor-level rows.
create table if not exists public.landing_stats (
  page_id uuid not null references public.landing_pages (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  version text not null check (version in ('a', 'b')),
  day date not null default current_date,
  views integer not null default 0 check (views >= 0),
  leads integer not null default 0 check (leads >= 0),
  primary key (page_id, version, day)
);
create index if not exists landing_stats_workspace_idx on public.landing_stats (workspace_id);

-- 3. The people who filled in the form.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  page_id uuid references public.landing_pages (id) on delete cascade,
  version text check (version in ('a', 'b')),
  email text not null check (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  name text check (name is null or length(name) <= 120),
  company text check (company is null or length(company) <= 160),
  message text check (message is null or length(message) <= 2000),
  source jsonb not null default '{}' check (jsonb_typeof(source) = 'object' and length(source::text) <= 2000),
  ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists leads_workspace_idx on public.leads (workspace_id, created_at desc);
create index if not exists leads_page_idx on public.leads (page_id, created_at desc);

-- 4. Members of the business read and change their pages, and read or delete leads.
alter table public.landing_pages enable row level security;
alter table public.landing_stats enable row level security;
alter table public.leads enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'landing_pages' and policyname = 'members read landing_pages') then
    create policy "members read landing_pages" on public.landing_pages for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'landing_pages' and policyname = 'members insert landing_pages') then
    create policy "members insert landing_pages" on public.landing_pages for insert to authenticated with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'landing_pages' and policyname = 'members update landing_pages') then
    create policy "members update landing_pages" on public.landing_pages for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'landing_pages' and policyname = 'members delete landing_pages') then
    create policy "members delete landing_pages" on public.landing_pages for delete to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'landing_stats' and policyname = 'members read landing_stats') then
    create policy "members read landing_stats" on public.landing_stats for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'leads' and policyname = 'members read leads') then
    create policy "members read leads" on public.leads for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'leads' and policyname = 'members delete leads') then
    create policy "members delete leads" on public.leads for delete to authenticated using (public.is_member(workspace_id));
  end if;
end $$;

grant select, insert, update, delete on public.landing_pages to authenticated;
grant select on public.landing_stats to authenticated;
grant select, delete on public.leads to authenticated;

-- 5. A live page, as a visitor sees it. Nothing about the business beyond its name.
create or replace function public.landing_public(p_slug text)
returns table (slug text, name text, business text, versions jsonb, winner text, ask_company boolean, ask_message boolean, privacy_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.slug, p.name, w.name,
    -- Only what's shown on the page: not the owner's notes or fact lists.
    (select coalesce(jsonb_agg(jsonb_build_object('key', v->'key', 'headline', v->'headline', 'subhead', v->'subhead', 'points', v->'points', 'cta', v->'cta')), '[]'::jsonb)
       from jsonb_array_elements(p.versions) v),
    p.winner, p.ask_company, p.ask_message, p.privacy_url
  from public.landing_pages p
  join public.workspaces w on w.id = p.workspace_id
  where p.slug = lower(p_slug) and p.status = 'live';
$$;

-- 6. Count one view of one version of a live page.
create or replace function public.landing_view(p_slug text, p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  page public.landing_pages%rowtype;
begin
  select * into page from public.landing_pages where slug = lower(p_slug) and status = 'live';
  if not found then return; end if;
  if not exists (select 1 from jsonb_array_elements(page.versions) v where v->>'key' = p_version) then return; end if;
  insert into public.landing_stats (page_id, workspace_id, version, day, views, leads)
  values (page.id, page.workspace_id, p_version, current_date, 1, 0)
  on conflict (page_id, version, day) do update set views = public.landing_stats.views + 1;
end;
$$;

-- 7. Save a lead from a live page. At most 5 a quarter hour from one address,
--    and the same email on the same page within a day isn't saved twice.
--    Returns only what happened: 'saved', 'duplicate', 'busy' or 'closed'.
create or replace function public.landing_submit(
  p_slug text, p_version text, p_email text, p_name text, p_company text, p_message text, p_source jsonb, p_ip_hash text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  page public.landing_pages%rowtype;
  clean_email text := lower(trim(p_email));
begin
  select * into page from public.landing_pages where slug = lower(p_slug) and status = 'live';
  if not found then
    return 'closed';
  end if;
  if not exists (select 1 from jsonb_array_elements(page.versions) v where v->>'key' = p_version) then
    p_version := (page.versions->0)->>'key';
  end if;
  if p_ip_hash is not null and (
    select count(*) from public.leads l where l.page_id = page.id and l.ip_hash = p_ip_hash and l.created_at > now() - interval '15 minutes'
  ) >= 5 then
    return 'busy';
  end if;
  if exists (select 1 from public.leads l where l.page_id = page.id and l.email = clean_email and l.created_at > now() - interval '1 day') then
    return 'duplicate';
  end if;
  insert into public.leads (workspace_id, page_id, version, email, name, company, message, source, ip_hash)
  values (
    page.workspace_id, page.id, p_version, clean_email,
    nullif(left(trim(coalesce(p_name, '')), 120), ''),
    case when page.ask_company then nullif(left(trim(coalesce(p_company, '')), 160), '') end,
    case when page.ask_message then nullif(left(trim(coalesce(p_message, '')), 2000), '') end,
    coalesce(p_source, '{}'::jsonb),
    p_ip_hash
  );
  insert into public.landing_stats (page_id, workspace_id, version, day, views, leads)
  values (page.id, page.workspace_id, p_version, current_date, 0, 1)
  on conflict (page_id, version, day) do update set leads = public.landing_stats.leads + 1;
  return 'saved';
end;
$$;

revoke execute on function public.landing_public(text) from public;
revoke execute on function public.landing_view(text, text) from public;
revoke execute on function public.landing_submit(text, text, text, text, text, text, jsonb, text) from public;
grant execute on function public.landing_public(text) to anon, authenticated;
grant execute on function public.landing_view(text, text) to anon, authenticated;
grant execute on function public.landing_submit(text, text, text, text, text, text, jsonb, text) to anon, authenticated;
