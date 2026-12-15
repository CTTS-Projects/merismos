-- Follow-up emails for new leads. One sequence per business. When it's on,
-- each new lead from a landing page is put in the "emails" group or, about 1 in
-- 10, in the "holdout" group that gets nothing, so the owner can see what the
-- emails add. A lead stops getting emails when they become a customer,
-- unsubscribe, or the owner stops them. Safe to run more than once.

-- 0. Writing the emails with AI is counted like other runs.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies', 'agent', 'ai_fixes', 'landing_page', 'follow_ups'));

-- 1. The sequence. Steps: [{ day, subject, body }], 1 to 5 of them.
create table if not exists public.follow_up_flows (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'on', 'off')),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 5),
  from_name text check (from_name is null or length(from_name) between 1 and 80),
  reply_to text check (reply_to is null or (length(reply_to) <= 254 and reply_to ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  holdout numeric not null default 0.1 check (holdout >= 0 and holdout <= 0.5),
  turned_on_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.follow_up_flows enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'follow_up_flows' and policyname = 'members read follow_up_flows') then
    create policy "members read follow_up_flows" on public.follow_up_flows for select to authenticated using (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'follow_up_flows' and policyname = 'members insert follow_up_flows') then
    create policy "members insert follow_up_flows" on public.follow_up_flows for insert to authenticated with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'follow_up_flows' and policyname = 'members update follow_up_flows') then
    create policy "members update follow_up_flows" on public.follow_up_flows for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
  if not exists (select 1 from pg_policies where tablename = 'leads' and policyname = 'members update leads') then
    create policy "members update leads" on public.leads for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
  end if;
end $$;
grant select, insert, update on public.follow_up_flows to authenticated;

-- 2. Each lead's place in the sequence.
alter table public.leads add column if not exists flow_group text check (flow_group in ('emails', 'holdout'));
alter table public.leads add column if not exists flow_step integer not null default 0 check (flow_step between 0 and 5);
alter table public.leads add column if not exists flow_next_at timestamptz;
alter table public.leads add column if not exists flow_stopped text check (flow_stopped in ('customer', 'unsubscribed', 'owner', 'done', 'failed'));
alter table public.leads add column if not exists customer_at timestamptz;
alter table public.leads add column if not exists unsubscribed_at timestamptz;
alter table public.leads add column if not exists unsub_token text unique check (unsub_token is null or unsub_token ~ '^[0-9a-f]{64}$');
create index if not exists leads_flow_due_idx on public.leads (flow_next_at) where flow_group = 'emails' and flow_stopped is null;
-- Owners may mark a customer or stop a lead's emails, and nothing else.
grant update (customer_at, flow_stopped, flow_next_at) on public.leads to authenticated;

-- 3. Saving a lead also puts it in the sequence when the sequence is on,
--    unless that email has unsubscribed from this business before.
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
  flow public.follow_up_flows%rowtype;
  clean_email text := lower(trim(p_email));
  grp text := null;
  next_at timestamptz := null;
  token text := null;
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

  select * into flow from public.follow_up_flows f where f.workspace_id = page.workspace_id and f.status = 'on' and jsonb_array_length(f.steps) > 0;
  if found and not exists (
    select 1 from public.leads l where l.workspace_id = page.workspace_id and l.email = clean_email and (l.unsubscribed_at is not null or l.flow_group is not null)
  ) then
    grp := case when random() < flow.holdout then 'holdout' else 'emails' end;
    if grp = 'emails' then
      next_at := now() + make_interval(days => greatest(0, coalesce((flow.steps->0->>'day')::int, 0)));
    end if;
    token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  end if;

  insert into public.leads (workspace_id, page_id, version, email, name, company, message, source, ip_hash, flow_group, flow_next_at, unsub_token)
  values (
    page.workspace_id, page.id, p_version, clean_email,
    nullif(left(trim(coalesce(p_name, '')), 120), ''),
    case when page.ask_company then nullif(left(trim(coalesce(p_company, '')), 160), '') end,
    case when page.ask_message then nullif(left(trim(coalesce(p_message, '')), 2000), '') end,
    coalesce(p_source, '{}'::jsonb),
    p_ip_hash,
    grp, next_at, token
  );
  insert into public.landing_stats (page_id, workspace_id, version, day, views, leads)
  values (page.id, page.workspace_id, p_version, current_date, 0, 1)
  on conflict (page_id, version, day) do update set leads = public.landing_stats.leads + 1;
  return 'saved';
end;
$$;

-- 4. Unsubscribe from a link in an email: no sign-in, just the lead's own token.
--    Every lead with that email in that business stops getting emails.
create or replace function public.follow_up_unsubscribe(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_lead public.leads%rowtype;
  business text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into found_lead from public.leads where unsub_token = p_token;
  if not found then return null; end if;
  update public.leads
    set unsubscribed_at = coalesce(unsubscribed_at, now()), flow_stopped = coalesce(flow_stopped, 'unsubscribed'), flow_next_at = null
    where workspace_id = found_lead.workspace_id and email = found_lead.email;
  select name into business from public.workspaces where id = found_lead.workspace_id;
  return coalesce(business, 'this business');
end;
$$;

revoke execute on function public.follow_up_unsubscribe(text) from public;
grant execute on function public.follow_up_unsubscribe(text) to anon, authenticated;
