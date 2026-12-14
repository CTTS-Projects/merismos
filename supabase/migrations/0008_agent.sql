-- The agent: it works through ads and outreach on its own every day. What it
-- may do by itself, and what it must ask about first, is set per workspace.
-- Everything it proposes or does is a task here. Safe to run more than once.

-- 1. Cal.com joins the connections table (each workspace's own key, encrypted by the app).
alter table public.connections drop constraint if exists connections_platform_check;
alter table public.connections
  add constraint connections_platform_check
  check (platform in ('meta', 'google', 'linkedin', 'tiktok', 'x', 'microsoft', 'hubspot', 'instantly', 'apollo', 'calcom'));

-- 2. The agent's own AI runs (follow-ups and version B emails) are counted like other runs.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies', 'agent'));

-- 3. Per campaign: when replies were last read, meetings booked through Cal.com,
--    and the people as one-way hashes (to match bookings without keeping addresses).
alter table public.outreach_campaigns add column if not exists replies_checked_at timestamptz;
alter table public.outreach_campaigns add column if not exists meetings jsonb not null default '[]';
alter table public.outreach_campaigns add column if not exists lead_hashes text[] not null default '{}';

-- 4. The agent's settings: on or off, and a mode for each rule.
create table if not exists public.agent_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  enabled boolean not null default true,
  rules jsonb not null default '{}',
  last_run_at timestamptz,
  last_run jsonb not null default '{}',
  running_until timestamptz,
  updated_at timestamptz not null default now()
);

-- 5. Tasks: what the agent proposes (waiting), did (done), or was told not to (dismissed).
create table if not exists public.agent_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  area text not null check (area in ('ads', 'outreach')),
  kind text not null check (length(kind) <= 40),
  status text not null default 'waiting' check (status in ('waiting', 'done', 'dismissed', 'failed')),
  title text not null check (length(title) <= 300),
  reason text not null default '' check (length(reason) <= 2000),
  detail jsonb not null default '{}',
  key text not null check (length(key) <= 300),
  due_at timestamptz,
  auto boolean not null default false,
  result text check (length(result) <= 1000),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);

-- One open task per thing: the agent never asks twice about the same campaign or reply.
create unique index if not exists agent_tasks_open_key on public.agent_tasks (workspace_id, key) where status = 'waiting';
create index if not exists agent_tasks_workspace on public.agent_tasks (workspace_id, created_at desc);

alter table public.agent_settings enable row level security;
alter table public.agent_tasks enable row level security;

do $$
declare t text;
begin
  foreach t in array array['agent_settings', 'agent_tasks'] loop
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members read %s', t)) then
      execute format('create policy "members read %1$s" on public.%1$I for select to authenticated using (public.is_member(workspace_id))', t);
    end if;
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members insert %s', t)) then
      execute format('create policy "members insert %1$s" on public.%1$I for insert to authenticated with check (public.is_member(workspace_id))', t);
    end if;
    if not exists (select 1 from pg_policies where tablename = t and policyname = format('members update %s', t)) then
      execute format('create policy "members update %1$s" on public.%1$I for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
    end if;
  end loop;
end $$;

revoke all on public.agent_settings from anon, authenticated;
revoke all on public.agent_tasks from anon, authenticated;
grant select, insert, update on public.agent_settings to authenticated;
grant select, insert, update on public.agent_tasks to authenticated;
