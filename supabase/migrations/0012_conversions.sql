-- Server-side conversions: leads and sales sent to Meta and TikTok from the
-- server. Per business: the pixel IDs, access tokens (encrypted by the app)
-- and a site key for the business's own website to report events. Each event
-- sent is logged without any personal data. Safe to run more than once.

create table if not exists public.conversion_settings (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  meta_pixel text check (meta_pixel is null or meta_pixel ~ '^[0-9]{5,25}$'),
  meta_token_ciphertext text,
  meta_token_hint text check (meta_token_hint is null or length(meta_token_hint) <= 8),
  tiktok_pixel text check (tiktok_pixel is null or tiktok_pixel ~ '^[A-Z0-9]{8,40}$'),
  tiktok_token_ciphertext text,
  tiktok_token_hint text check (tiktok_token_hint is null or length(tiktok_token_hint) <= 8),
  -- The site key itself is shown once; only its SHA-256 is kept.
  site_key_hash text unique check (site_key_hash is null or site_key_hash ~ '^[0-9a-f]{64}$'),
  site_key_hint text check (site_key_hint is null or length(site_key_hint) <= 8),
  send_page_leads boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.conversion_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  event_name text not null check (event_name in ('Lead', 'Purchase', 'CompleteRegistration', 'Contact', 'Schedule')),
  event_id text not null check (length(event_id) between 1 and 100),
  source text not null check (source in ('page', 'site', 'test')),
  value numeric check (value is null or (value >= 0 and value < 1000000000)),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  -- Per platform: 'sent', 'off' or a short error.
  sent jsonb not null default '{}' check (jsonb_typeof(sent) = 'object' and length(sent::text) <= 1000),
  created_at timestamptz not null default now(),
  unique (workspace_id, event_id)
);
create index if not exists conversion_events_workspace_idx on public.conversion_events (workspace_id, created_at desc);

alter table public.conversion_settings enable row level security;
alter table public.conversion_events enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'conversion_settings' and policyname = 'members read conversion_settings') then
    create policy "members read conversion_settings" on public.conversion_settings for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'conversion_settings' and policyname = 'members insert conversion_settings') then
    create policy "members insert conversion_settings" on public.conversion_settings for insert to authenticated with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'conversion_settings' and policyname = 'members update conversion_settings') then
    create policy "members update conversion_settings" on public.conversion_settings for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'conversion_events' and policyname = 'members read conversion_events') then
    create policy "members read conversion_events" on public.conversion_events for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'conversion_events' and policyname = 'members insert conversion_events') then
    create policy "members insert conversion_events" on public.conversion_events for insert to authenticated with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'conversion_events' and policyname = 'members update conversion_events') then
    create policy "members update conversion_events" on public.conversion_events for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
end $$;

grant select, insert, update on public.conversion_settings to authenticated;
grant select, insert, update on public.conversion_events to authenticated;
