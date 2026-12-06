-- The home page (/) and the map's অন্বেষণ panel: what the admin chose (Admin → হোম পেজ).
--   home_settings          one row, key 'home': which sections show and in what order, the featured
--                          collections and districts (slugs, in order). No row = the defaults.
--   stories.home_featured  "হোম পেজে দেখান": the place is a pin on the home page's drawn map and on
--                          the map at country zoom. None featured = the most opened places.
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

create table if not exists public.home_settings (
  key        text        primary key,
  value      jsonb       not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

drop trigger if exists home_settings_touch on public.home_settings;
create trigger home_settings_touch before update on public.home_settings
  for each row execute function public.touch_updated_at();

alter table public.home_settings enable row level security;

-- Anyone can read it (it only says what the public home page shows).
drop policy if exists "Anyone can read home settings" on public.home_settings;
create policy "Anyone can read home settings" on public.home_settings
  for select using (true);

-- Only admins write it (the site's server writes with the service key, which bypasses RLS).
drop policy if exists "Admins can change home settings" on public.home_settings;
create policy "Admins can change home settings" on public.home_settings
  for all to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

-- Featured places. Visitors read stories through the existing "Anyone can read visible stories"
-- policy; writes go through the server as before.
alter table public.stories add column if not exists home_featured boolean not null default false;
create index if not exists stories_home_featured on public.stories (home_featured) where home_featured;
