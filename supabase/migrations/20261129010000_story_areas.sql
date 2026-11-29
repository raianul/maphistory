-- Each place's district and division (slugs, e.g. 'gazipur' / 'dhaka'), set by the app when a place
-- is saved or its pin moves. '' = checked, outside Bangladesh. Places saved before this are filled
-- in by the app on its own (the first time the map's counts are worked out after this runs).
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

alter table public.stories add column if not exists district text;
alter table public.stories add column if not exists division text;

create index if not exists stories_district_on_map on public.stories (district) where show_on_map;
create index if not exists stories_area_unset on public.stories (id) where district is null;

-- How many places on the map each district has (divisions are the sum of their districts).
create or replace function public.area_counts() returns table (district text, n bigint)
language sql stable as $$
  select district, count(*) from public.stories
  where show_on_map and status in ('verified', 'ai') and district is not null and district <> ''
  group by district;
$$;

revoke execute on function public.area_counts() from public, anon, authenticated;
grant  execute on function public.area_counts() to service_role;
