-- Early-access requests from the website, where each workspace's weekly
-- summary is sent, and HubSpot as a per-workspace connection.
-- Safe to run more than once.

-- 1. Early-access requests from merismos.io. Only the server writes and reads
--    these (with the secret key); nobody signed in or out can see them.
create table if not exists public.access_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (length(email) <= 320),
  website text check (length(website) <= 300),
  note text check (length(note) <= 1000),
  created_at timestamptz not null default now()
);

alter table public.access_requests enable row level security;
revoke all on public.access_requests from anon, authenticated;

-- 2. Where the weekly summary goes. Chat links are encrypted by the app
--    (they let anyone post to the channel), email addresses are stored plain.
create table if not exists public.report_channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('email', 'slack', 'teams', 'google_chat')),
  label text not null check (length(label) <= 200),
  recipients text[],
  secret_ciphertext text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'email') = (recipients is not null)),
  check ((kind = 'email') = (secret_ciphertext is null))
);

create index if not exists report_channels_workspace on public.report_channels (workspace_id);

alter table public.report_channels enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'report_channels' and policyname = 'members read report channels') then
    create policy "members read report channels" on public.report_channels for select using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'report_channels' and policyname = 'members add report channels') then
    create policy "members add report channels" on public.report_channels for insert with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'report_channels' and policyname = 'members remove report channels') then
    create policy "members remove report channels" on public.report_channels for delete using (public.is_member(workspace_id));
  end if;
end $$;

revoke all on public.report_channels from anon, authenticated;
grant select, insert, delete on public.report_channels to authenticated;

-- 3. HubSpot joins the connections table, so each workspace connects its own.
alter table public.connections drop constraint if exists connections_platform_check;
alter table public.connections
  add constraint connections_platform_check
  check (platform in ('meta', 'google', 'linkedin', 'tiktok', 'x', 'microsoft', 'hubspot'));
