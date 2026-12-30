-- Hold scheduled follow-ups without recorded permission and require sender details.
alter table public.follow_up_flows add column if not exists postal_address text
  check (postal_address is null or length(trim(postal_address)) between 1 and 500);

alter table public.leads add column if not exists follow_up_consent_at timestamptz;
update public.follow_up_flows
set status = 'off', updated_at = now()
where status = 'on' and (postal_address is null or reply_to is null);

-- Live forms only offer follow-up emails when the sequence can actually send.
create or replace function public.landing_follow_ups_available(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.landing_pages p
    join public.follow_up_flows f on f.workspace_id = p.workspace_id
    where p.slug = lower(p_slug) and p.status = 'live' and f.status = 'on'
      and f.postal_address is not null and f.reply_to is not null and jsonb_array_length(f.steps) > 0
  );
$$;
revoke execute on function public.landing_follow_ups_available(text) from public;
grant execute on function public.landing_follow_ups_available(text) to anon, authenticated;

create or replace function public.landing_submit(
  p_slug text, p_version text, p_email text, p_name text, p_company text, p_message text, p_source jsonb, p_ip_hash text, p_follow_up_consent boolean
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

  select * into flow from public.follow_up_flows f where f.workspace_id = page.workspace_id and f.status = 'on'
    and f.postal_address is not null and f.reply_to is not null and jsonb_array_length(f.steps) > 0;
  if found and p_follow_up_consent is true and not exists (
    select 1 from public.leads l where l.workspace_id = page.workspace_id and l.email = clean_email
      and (l.unsubscribed_at is not null or l.follow_up_consent_at is not null)
  ) then
    grp := case when random() < flow.holdout then 'holdout' else 'emails' end;
    if grp = 'emails' then
      next_at := now() + make_interval(days => greatest(0, coalesce((flow.steps->0->>'day')::int, 0)));
    end if;
    token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  end if;

  insert into public.leads (workspace_id, page_id, version, email, name, company, message, source, ip_hash, flow_group, flow_next_at, unsub_token, follow_up_consent_at)
  values (
    page.workspace_id, page.id, p_version, clean_email,
    nullif(left(trim(coalesce(p_name, '')), 120), ''),
    case when page.ask_company then nullif(left(trim(coalesce(p_company, '')), 160), '') end,
    case when page.ask_message then nullif(left(trim(coalesce(p_message, '')), 2000), '') end,
    coalesce(p_source, '{}'::jsonb),
    p_ip_hash,
    grp, next_at, token, case when grp is not null then now() end
  );
  insert into public.landing_stats (page_id, workspace_id, version, day, views, leads)
  values (page.id, page.workspace_id, p_version, current_date, 0, 1)
  on conflict (page_id, version, day) do update set leads = public.landing_stats.leads + 1;
  return 'saved';
end;
$$;

revoke execute on function public.landing_submit(text, text, text, text, text, text, jsonb, text, boolean) from public;
grant execute on function public.landing_submit(text, text, text, text, text, text, jsonb, text, boolean) to anon, authenticated;

-- Keep open forms and older app deployments working without enrolling recipients.
create or replace function public.landing_submit(
  p_slug text, p_version text, p_email text, p_name text, p_company text, p_message text, p_source jsonb, p_ip_hash text
)
returns text
language sql
set search_path = ''
as $$
  select public.landing_submit(p_slug, p_version, p_email, p_name, p_company, p_message, p_source, p_ip_hash, false);
$$;
