-- Daily connection checks: when each ad connection was last tested, what is
-- wrong with it (if anything), and what the workspace was last told about, so
-- the same problem is only emailed once. Safe to run more than once.

alter table public.connections add column if not exists checked_at timestamptz;
alter table public.connections add column if not exists problem text;
alter table public.connections add column if not exists alerted text;
