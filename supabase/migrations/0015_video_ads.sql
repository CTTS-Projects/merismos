-- Video ad scripts are saved like other research runs, and each voiceover counts as a run (towards the daily limit). Safe to run more than once.
alter table public.research_runs drop constraint if exists research_runs_kind_check;
alter table public.research_runs
  add constraint research_runs_kind_check
  check (kind in ('customers', 'competitors', 'visibility', 'tracking', 'report', 'ads', 'ad_drafts', 'content', 'best_seller', 'outreach_emails', 'outreach_replies', 'agent', 'ai_fixes', 'landing_page', 'follow_ups', 'competitor_ads', 'video_scripts', 'voiceover'));
