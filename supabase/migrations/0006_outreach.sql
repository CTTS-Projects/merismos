-- Email outreach. Each workspace connects its own Instantly (sends from its
-- own mailboxes) and, if it wants, its own Apollo (finds people). Campaigns
-- Merismos starts are kept here; the people in them live in Instantly once a
-- campaign starts. Safe to run more than once.

-- 1. Instantly and Apollo join the connections table. Keys are encrypted by the app.
alter table public.connections drop constraint if exists connections_platform_check;
alter table public.connections
  add constraint connections_platform_check
  check (platform in ('meta', 'google', 'linkedin', 'tiktok', 'x', 'microsoft', 'hubspot', 'instantly', 'apollo'));

-- 2. Two more kinds of saved run: written outreach emails and sorted replies.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies'));

-- 3. Who the emails are from, and who must never be emailed.
create table if not exists public.outreach_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  sender_name text not null default '' check (length(sender_name) <= 120),
  postal_address text not null default '' check (length(postal_address) <= 300),
  booking_link text not null default '' check (length(booking_link) <= 300),
  do_not_email text[] not null default '{}' check (cardinality(do_not_email) <= 5000),
  updated_at timestamptz not null default now()
);

-- 4. Campaigns. A draft holds the people and emails being prepared; once it
--    starts, the people move to Instantly and only the count stays here.
create table if not exists public.outreach_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (length(name) <= 200),
  status text not null default 'draft' check (status in ('draft', 'sending', 'paused', 'finished', 'failed')),
  instantly_campaign_id text,
  people jsonb not null default '[]',
  people_count integer not null default 0,
  emails jsonb not null default '[]',
  facts jsonb not null default '{}',
  senders text[] not null default '{}',
  daily_limit integer,
  timezone text,
  replies jsonb not null default '{}',
  error text check (length(error) <= 1000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz
);

create index if not exists outreach_campaigns_workspace on public.outreach_campaigns (workspace_id, created_at desc);

alter table public.outreach_settings enable row level security;
alter table public.outreach_campaigns enable row level security;

do $$
declare t text;
begin
  foreach t in array array['outreach_settings', 'outreach_campaigns'] loop
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members read %s', t)) then
      execute format('create policy "members read %1$s" on public.%1$I for select to authenticated using (public.is_member(workspace_id))', t);
    end if;
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members insert %s', t)) then
      execute format('create policy "members insert %1$s" on public.%1$I for insert to authenticated with check (public.is_member(workspace_id))', t);
    end if;
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members update %s', t)) then
      execute format('create policy "members update %1$s" on public.%1$I for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
    end if;
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members delete %s', t)) then
      execute format('create policy "members delete %1$s" on public.%1$I for delete to authenticated using (public.is_member(workspace_id))', t);
    end if;
  end loop;
end $$;

revoke all on public.outreach_settings from anon, authenticated;
revoke all on public.outreach_campaigns from anon, authenticated;
grant select, insert, update, delete on public.outreach_settings to authenticated;
grant select, insert, update, delete on public.outreach_campaigns to authenticated;
