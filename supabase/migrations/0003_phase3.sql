-- Phase 3: connected ad accounts and CRM, and two more kinds of saved run.
-- Safe to run more than once.

-- One connection per platform per workspace. The access token is encrypted
-- by the app (AES-256-GCM with CONNECTOR_ENCRYPTION_KEY) before it is stored,
-- so the database never holds a usable token.
create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  platform text not null check (platform in ('meta', 'google', 'linkedin', 'tiktok', 'x', 'microsoft')),
  status text not null default 'active' check (status in ('active', 'expired')),
  account_id text,
  account_name text,
  currency text,
  accounts jsonb not null default '[]',
  token_ciphertext text not null,
  token_expires_at timestamptz,
  connected_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, platform)
);

alter table public.connections enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'connections' and policyname = 'members read connections') then
    create policy "members read connections" on public.connections for select using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'connections' and policyname = 'members add connections') then
    create policy "members add connections" on public.connections for insert with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'connections' and policyname = 'members update connections') then
    create policy "members update connections" on public.connections for update using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'connections' and policyname = 'members remove connections') then
    create policy "members remove connections" on public.connections for delete using (public.is_member(workspace_id));
  end if;
end $$;

revoke all on public.connections from anon, authenticated;
grant select, insert, update, delete on public.connections to authenticated;

-- Saved runs can now also be an ads check or a set of ad drafts.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts'));
