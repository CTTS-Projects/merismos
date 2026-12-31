-- Keep brand evidence alongside each workspace's saved values.
alter table public.brand_kits
  add column if not exists source_details jsonb check (jsonb_typeof(source_details) = 'object');

alter table public.brand_kits drop constraint if exists brand_kits_source_url_check;
alter table public.brand_kits
  add constraint brand_kits_source_url_check check (source_url is null or length(source_url) <= 2048);
