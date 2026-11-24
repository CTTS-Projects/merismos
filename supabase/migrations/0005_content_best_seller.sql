-- Two more kinds of saved run: Content (what's trending and the pieces made
-- from it) and the Best-seller plan. Safe to run more than once.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller'));
