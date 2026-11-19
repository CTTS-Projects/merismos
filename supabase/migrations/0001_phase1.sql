-- Merismos · Phase 1 schema
-- Workspaces, website sources, analyses, Business Twin versions, claims,
-- segments and an append-only audit log. Every table uses row-level security:
-- people only ever see rows from workspaces they belong to.

-- --------------------------------------------------------------------------
-- Workspaces and membership
-- --------------------------------------------------------------------------

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index if not exists workspace_members_user_idx on public.workspace_members (user_id);

-- Membership check used by every policy. SECURITY DEFINER so it can read
-- workspace_members without recursing through that table's own policy.
create or replace function public.is_member(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid()
  );
$$;

-- Creates a workspace and makes the caller its owner, atomically.
create or replace function public.create_workspace(p_name text, p_domain text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  ws uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.workspaces (name, domain, created_by)
  values (p_name, p_domain, auth.uid())
  returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (ws, auth.uid(), 'owner');
  return ws;
end;
$$;

-- --------------------------------------------------------------------------
-- Evidence: analyses, sources, twins, claims, segments
-- --------------------------------------------------------------------------

create table if not exists public.analyses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  url text not null,
  status text not null default 'running' check (status in ('running', 'complete', 'failed')),
  reader text,
  model text,
  pages_read integer not null default 0,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 4) not null default 0,
  error text,
  result jsonb,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists analyses_workspace_idx on public.analyses (workspace_id, created_at desc);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  analysis_id uuid references public.analyses (id) on delete set null,
  kind text not null default 'web_page',
  url text not null,
  title text,
  content text,
  content_hash text,
  fetched_at timestamptz not null default now()
);

create index if not exists sources_workspace_idx on public.sources (workspace_id, fetched_at desc);

create table if not exists public.business_twins (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  analysis_id uuid references public.analyses (id) on delete set null,
  version integer not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'superseded')),
  company_name text not null,
  summary text,
  positioning text,
  primary_buyer text,
  problem text,
  outcome text,
  sales_motion text,
  never_claim text[] not null default '{}',
  facts jsonb not null default '[]',
  created_at timestamptz not null default now(),
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  unique (workspace_id, version)
);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  twin_id uuid references public.business_twins (id) on delete cascade,
  source_id uuid references public.sources (id) on delete set null,
  statement text not null,
  category text not null default 'offer',
  status text not null default 'inferred' check (status in ('approved', 'inferred', 'disputed', 'expired')),
  confidence integer not null default 50,
  quote text,
  quote_verified boolean not null default false,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists claims_twin_idx on public.claims (twin_id);

create table if not exists public.segments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  twin_id uuid references public.business_twins (id) on delete cascade,
  name text not null,
  fit integer not null default 0,
  reason text,
  why_it_fits text[] not null default '{}',
  risks text[] not null default '{}',
  angle text,
  status text not null default 'discovery' check (status in ('scaling', 'testing', 'discovery', 'paused')),
  created_at timestamptz not null default now()
);

create index if not exists segments_twin_idx on public.segments (twin_id);

-- --------------------------------------------------------------------------
-- Audit log (append-only: no update or delete policies exist)
-- --------------------------------------------------------------------------

create table if not exists public.audit_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  actor_id uuid default auth.uid() references auth.users (id) on delete set null,
  action text not null,
  subject_type text,
  subject_id uuid,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists audit_events_workspace_idx on public.audit_events (workspace_id, created_at desc);

-- Approves one twin version, supersedes the previous approved version,
-- approves its source-verified claims and records the decision. Runs with the
-- caller's permissions, so row-level security still applies.
create or replace function public.approve_twin(p_twin uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  ws uuid;
  approved_claims integer;
begin
  select workspace_id into ws from public.business_twins where id = p_twin;
  if ws is null then
    raise exception 'Business twin not found';
  end if;

  update public.business_twins
     set status = 'superseded'
   where workspace_id = ws and status = 'approved' and id <> p_twin;

  update public.business_twins
     set status = 'approved', approved_by = auth.uid(), approved_at = now()
   where id = p_twin;

  update public.claims
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
   where twin_id = p_twin and quote_verified and status = 'inferred';
  get diagnostics approved_claims = row_count;

  insert into public.audit_events (workspace_id, action, subject_type, subject_id, detail)
  values (ws, 'business_twin.approved', 'business_twin', p_twin,
          jsonb_build_object('claims_approved', approved_claims));
end;
$$;

-- --------------------------------------------------------------------------
-- Row-level security
-- --------------------------------------------------------------------------

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.analyses enable row level security;
alter table public.sources enable row level security;
alter table public.business_twins enable row level security;
alter table public.claims enable row level security;
alter table public.segments enable row level security;
alter table public.audit_events enable row level security;

drop policy if exists "members read workspaces" on public.workspaces;
create policy "members read workspaces" on public.workspaces
  for select to authenticated using (public.is_member(id));
drop policy if exists "members update workspaces" on public.workspaces;
create policy "members update workspaces" on public.workspaces
  for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists "members read membership" on public.workspace_members;
create policy "members read membership" on public.workspace_members
  for select to authenticated using (user_id = auth.uid() or public.is_member(workspace_id));

do $$
declare
  t text;
begin
  foreach t in array array['analyses', 'sources', 'business_twins', 'claims', 'segments'] loop
    execute format('drop policy if exists "members read %1$s" on public.%1$I', t);
    execute format('create policy "members read %1$s" on public.%1$I for select to authenticated using (public.is_member(workspace_id))', t);
    execute format('drop policy if exists "members insert %1$s" on public.%1$I', t);
    execute format('create policy "members insert %1$s" on public.%1$I for insert to authenticated with check (public.is_member(workspace_id))', t);
    execute format('drop policy if exists "members update %1$s" on public.%1$I', t);
    execute format('create policy "members update %1$s" on public.%1$I for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
  end loop;
end;
$$;

drop policy if exists "members read audit" on public.audit_events;
create policy "members read audit" on public.audit_events
  for select to authenticated using (public.is_member(workspace_id));
drop policy if exists "members append audit" on public.audit_events;
create policy "members append audit" on public.audit_events
  for insert to authenticated with check (public.is_member(workspace_id) and actor_id = auth.uid());

-- --------------------------------------------------------------------------
-- Privileges: signed-in users only; anonymous visitors get nothing.
-- --------------------------------------------------------------------------

revoke all on public.workspaces, public.workspace_members, public.analyses, public.sources,
  public.business_twins, public.claims, public.segments, public.audit_events from anon;

-- Supabase grants broad table rights by default; narrow them so the audit log
-- is append-only and membership changes only happen through create_workspace.
revoke all on public.workspaces, public.workspace_members, public.analyses, public.sources,
  public.business_twins, public.claims, public.segments, public.audit_events from authenticated;

grant select, update on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update on public.analyses, public.sources, public.business_twins,
  public.claims, public.segments to authenticated;
grant select, insert on public.audit_events to authenticated;

revoke execute on function public.create_workspace(text, text) from public, anon;
revoke execute on function public.approve_twin(uuid) from public, anon;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.create_workspace(text, text) to authenticated;
grant execute on function public.approve_twin(uuid) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
