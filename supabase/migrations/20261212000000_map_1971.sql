-- মুক্তিযুদ্ধের মানচিত্র (/1971): what kind of 1971 event a story is, for the map's filter chips
-- and marker colours, and extra markers for an event that happened in several places
-- (Operation Jackpot). Places on the /1971 map get their kind from their name in code
-- (src/lib/map1971.ts), so the stories table is unchanged.
--
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

alter table public.historical_events
  add column if not exists map_kind   text,
  add column if not exists extra_pins jsonb;

alter table public.historical_events drop constraint if exists historical_events_map_kind;
alter table public.historical_events add constraint historical_events_map_kind check (
  map_kind is null or map_kind in ('battle', 'resistance', 'massacre', 'birsreshtho', 'liberation', 'turning', 'memorial')
);

-- An array of { name, lat, lng } (or null).
alter table public.historical_events drop constraint if exists historical_events_extra_pins;
alter table public.historical_events add constraint historical_events_extra_pins check (
  extra_pins is null or (jsonb_typeof(extra_pins) = 'array' and jsonb_array_length(extra_pins) <= 20)
);

comment on column public.historical_events.map_kind is
  'The /1971 map: battle | resistance | massacre | birsreshtho | liberation | turning | memorial. Null: shown under সব only (or guessed from the title).';
comment on column public.historical_events.extra_pins is
  'The /1971 map: more markers for the same event, [{ "name": "...", "lat": 23.7, "lng": 90.4 }].';

-- The feature switch for /1971 starts off (it opens on 16 December from Admin → Settings).
insert into public.site_features (key, enabled) values ('map1971', false) on conflict (key) do nothing;
