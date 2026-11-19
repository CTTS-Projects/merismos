-- Merismos Phase 2: better inputs.
-- Customer research, competitor research, AI-answer visibility, the tracking
-- check and weekly reports. Each run is stored whole (input, result, cost) so
-- results can be compared week to week and every agent can read them.
-- Safe to run more than once.

create table if not exists public.research_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report')),
  status text not null default 'running' check (status in ('running', 'complete', 'failed')),
  input jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  model text,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 4) not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists research_runs_recent on public.research_runs (workspace_id, kind, created_at desc);

-- Lists a workspace keeps between runs: competitor domains and buyer questions.
create table if not exists public.workspace_inputs (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('competitors', 'questions')),
  items jsonb not null default '[]'::jsonb,
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, kind)
);

alter table public.research_runs enable row level security;
alter table public.workspace_inputs enable row level security;

do $$
declare t text;
begin
  foreach t in array array['research_runs', 'workspace_inputs'] loop
    execute format('drop policy if exists "members read %1$s" on public.%1$I', t);
    execute format('create policy "members read %1$s" on public.%1$I for select to authenticated using (public.is_member(workspace_id))', t);
    execute format('drop policy if exists "members insert %1$s" on public.%1$I', t);
    execute format('create policy "members insert %1$s" on public.%1$I for insert to authenticated with check (public.is_member(workspace_id))', t);
    execute format('drop policy if exists "members update %1$s" on public.%1$I', t);
    execute format('create policy "members update %1$s" on public.%1$I for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id))', t);
  end loop;
end $$;

revoke all on public.research_runs, public.workspace_inputs from anon;
revoke all on public.research_runs, public.workspace_inputs from authenticated;
grant select, insert, update on public.research_runs, public.workspace_inputs to authenticated;
