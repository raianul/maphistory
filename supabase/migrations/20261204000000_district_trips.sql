-- "ঘুরে দেখুন": the AI's judgement of each district's places for a visit (must see / nice to see /
-- extra time, how long to stay, why go), made once per district and saved. The route itself is
-- worked out on the visitor's screen from the pins. places_key says which places were judged: when
-- the district's places on the map change, the next visitor's request judges them again.
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

create table if not exists public.district_trips (
  district    text        primary key,           -- district slug, e.g. 'bagerhat'
  places_key  text        not null,              -- hash of the judged places' slugs
  judgements  jsonb       not null,              -- [{ slug, tier, rank, visit_min, why_bn }]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists district_trips_touch on public.district_trips;
create trigger district_trips_touch before update on public.district_trips
  for each row execute function public.touch_updated_at();

-- Only the server reads and writes it (no policies: visitors can't).
alter table public.district_trips enable row level security;
