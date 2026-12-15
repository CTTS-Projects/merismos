-- People in a business, and looking after a business: invite teammates by an
-- emailed link, change roles, remove people, remove a business. Every change
-- goes through a function here that checks the caller is an owner, so the
-- tables themselves stay read-only to signed-in users. Safe to run more than once.

-- 1. Is the signed-in person an owner of this business?
create or replace function public.is_owner(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

-- 2. Invites. The link's token is only ever stored as a SHA-256 hash, so a
--    database read can't be turned into a working link. Links last 14 days.
create table if not exists public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320 and email = lower(email)),
  role text not null default 'editor' check (role in ('owner', 'editor')),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  invited_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null
);
create unique index if not exists workspace_invites_open on public.workspace_invites (workspace_id, email) where accepted_at is null;
create unique index if not exists workspace_invites_token on public.workspace_invites (token_hash);

alter table public.workspace_invites enable row level security;
drop policy if exists "members read invites" on public.workspace_invites;
create policy "members read invites" on public.workspace_invites
  for select to authenticated using (public.is_member(workspace_id));
drop policy if exists "owners cancel invites" on public.workspace_invites;
create policy "owners cancel invites" on public.workspace_invites
  for delete to authenticated using (public.is_owner(workspace_id) and accepted_at is null);
revoke all on public.workspace_invites from anon, authenticated;
grant select, delete on public.workspace_invites to authenticated;

-- 3. Who is in a business, with their email (members can't read auth.users).
create or replace function public.business_people(ws uuid)
returns table (user_id uuid, email text, role text, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.workspace_members m
  join auth.users u on u.id = m.user_id
  where m.workspace_id = ws and public.is_member(ws)
  order by m.created_at;
$$;

-- 4. Invite someone (owners only). Sending again replaces the old link.
create or replace function public.invite_to_business(ws uuid, p_email text, p_role text, p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean text := lower(trim(p_email));
begin
  if not public.is_owner(ws) then
    raise exception 'Only an owner can invite people.' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'editor') then
    raise exception 'Unknown role.' using errcode = '22023';
  end if;
  if clean !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'That isn''t an email address.' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.workspace_members m join auth.users u on u.id = m.user_id
    where m.workspace_id = ws and lower(u.email) = clean
  ) then
    return 'member';
  end if;
  delete from public.workspace_invites where workspace_id = ws and email = clean and accepted_at is null;
  insert into public.workspace_invites (workspace_id, email, role, token_hash)
  values (ws, clean, p_role, p_token_hash);
  return 'invited';
end;
$$;

-- 5. Accept an invite: the signed-in person's email must be the one invited.
create or replace function public.accept_invite(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_email text;
  invite public.workspace_invites%rowtype;
begin
  if me is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select lower(email) into my_email from auth.users where id = me;
  select * into invite from public.workspace_invites
  where token_hash = p_token_hash and accepted_at is null and created_at > now() - interval '14 days';
  if not found then
    raise exception 'This invite has expired or was already used.' using errcode = 'P0002';
  end if;
  if invite.email <> my_email then
    raise exception 'This invite is for another email address.' using errcode = '42501';
  end if;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (invite.workspace_id, me, invite.role)
  on conflict (workspace_id, user_id) do nothing;
  update public.workspace_invites set accepted_at = now(), accepted_by = me where id = invite.id;
  return invite.workspace_id;
end;
$$;

-- 5b. What the join page shows for a link, before anyone signs in: the business,
--     the invited email and whether the link still works. Only someone holding
--     the link has the token, and the hash can't be guessed.
create or replace function public.invite_preview(p_token_hash text)
returns table (business text, email text, role text, state text)
language sql
stable
security definer
set search_path = ''
as $$
  select w.name, i.email, i.role,
    case
      when i.accepted_at is not null then 'used'
      when i.created_at <= now() - interval '14 days' then 'expired'
      else 'open'
    end
  from public.workspace_invites i
  join public.workspaces w on w.id = i.workspace_id
  where i.token_hash = p_token_hash;
$$;

-- 6. Change someone's role (owners only). A business always keeps one owner.
create or replace function public.set_member_role(ws uuid, p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_owner(ws) then
    raise exception 'Only an owner can change roles.' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'editor') then
    raise exception 'Unknown role.' using errcode = '22023';
  end if;
  if p_role <> 'owner' and (
    select count(*) from public.workspace_members where workspace_id = ws and role = 'owner' and user_id <> p_user
  ) = 0 then
    raise exception 'A business needs at least one owner.' using errcode = '23514';
  end if;
  update public.workspace_members set role = p_role where workspace_id = ws and user_id = p_user;
end;
$$;

-- 7. Remove someone (owners), or leave (anyone). A business always keeps one owner.
create or replace function public.remove_member(ws uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user <> auth.uid() and not public.is_owner(ws) then
    raise exception 'Only an owner can remove people.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.workspace_members where workspace_id = ws and user_id = p_user) then
    return;
  end if;
  if (
    select count(*) from public.workspace_members where workspace_id = ws and role = 'owner' and user_id <> p_user
  ) = 0 then
    raise exception 'A business needs at least one owner. Make someone else an owner first, or remove the business.' using errcode = '23514';
  end if;
  delete from public.workspace_members where workspace_id = ws and user_id = p_user;
end;
$$;

-- 8. Remove a whole business (owners only). Everything in it goes too, including
--    stored ad and email connections. Refused while an email campaign is sending.
create or replace function public.delete_business(ws uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_owner(ws) then
    raise exception 'Only an owner can remove a business.' using errcode = '42501';
  end if;
  if exists (select 1 from public.outreach_campaigns where workspace_id = ws and status = 'sending') then
    raise exception 'An email campaign is still sending. Pause all sending on Outreach first.' using errcode = '55000';
  end if;
  delete from public.workspaces where id = ws;
end;
$$;

revoke execute on function public.is_owner(uuid) from public, anon;
revoke execute on function public.business_people(uuid) from public, anon;
revoke execute on function public.invite_to_business(uuid, text, text, text) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.set_member_role(uuid, uuid, text) from public, anon;
revoke execute on function public.remove_member(uuid, uuid) from public, anon;
revoke execute on function public.delete_business(uuid) from public, anon;
revoke execute on function public.invite_preview(text) from public;
grant execute on function public.is_owner(uuid) to authenticated;
grant execute on function public.business_people(uuid) to authenticated;
grant execute on function public.invite_to_business(uuid, text, text, text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.delete_business(uuid) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
