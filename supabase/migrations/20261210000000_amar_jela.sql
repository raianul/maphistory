-- "আমার জেলা" phase 1: visitors' own top-3 lists for their district, the AI-prepared suggestions
-- they pick from, reports, and the feature's settings. No login: a visitor is the hashed random id
-- in the `ondor_v` cookie (as for place 👍), and one list per visitor per district.
-- Run once in Supabase (after 20261209000000_scheduled_publish.sql): SQL Editor → New query →
-- paste → Run. Safe to run again.

-- Suggestions per district and category: prepared once by `pnpm fill-jela` (AI, labelled
-- "AI-প্রস্তাব"), later also visitors' repeated picks. Our own map places are read live, not stored.
create table if not exists public.jela_candidates (
  id          bigint generated always as identity primary key,
  district    text        not null check (district ~ '^[a-z]+(-[a-z]+)*$'),
  category    text        not null check (category in ('place', 'food', 'festival', 'craft', 'people', 'dialect')),
  name_bn     text        not null check (char_length(name_bn) between 1 and 60),
  reason_bn   text        not null default '' check (char_length(reason_bn) <= 200),
  source_url  text,
  place_slug  text,
  origin      text        not null default 'ai' check (origin in ('ai', 'visitor')),
  status      text        not null default 'active' check (status in ('active', 'hidden')),
  rank        smallint    not null default 99,
  created_at  timestamptz not null default now(),
  unique (district, category, name_bn)
);
create index if not exists jela_candidates_district on public.jela_candidates (district, category, rank);

-- One list per visitor per district. items: { "<category>": [{ "name": "...", "cid"?: 12,
-- "place"?: "<slug>", "own"?: true }, …up to 3] }. status: public (passed the checks), private
-- (failed or not yet checked: only its maker sees it), hidden (3 reports, or by the admin).
create table if not exists public.jela_lists (
  id           text        primary key check (id ~ '^[a-z0-9]{8}$'),
  district     text        not null check (district ~ '^[a-z]+(-[a-z]+)*$'),
  nickname     text        check (char_length(nickname) <= 20),
  items        jsonb       not null,
  visitor_hash text        not null check (char_length(visitor_hash) between 16 and 64),
  ip_day_hash  text,
  status       text        not null default 'private' check (status in ('public', 'private', 'hidden')),
  moderation   jsonb,                                  -- why it is private or hidden, for the admin
  team         boolean     not null default false,     -- "Place & Past টিমের তালিকা"
  reports      integer     not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (district, visitor_hash)
);
create index if not exists jela_lists_district on public.jela_lists (district, status, created_at desc);
create index if not exists jela_lists_ip_day on public.jela_lists (ip_day_hash);

drop trigger if exists jela_lists_touch on public.jela_lists;
create trigger jela_lists_touch before update on public.jela_lists
  for each row execute function public.touch_updated_at();

-- "রিপোর্ট": one per visitor per list. Three hide the list (done by the server).
create table if not exists public.jela_reports (
  list_id      text        not null references public.jela_lists (id) on delete cascade,
  visitor_hash text        not null,
  reason       text        check (char_length(reason) <= 200),
  created_at   timestamptz not null default now(),
  primary key (list_id, visitor_hash)
);

-- The feature's settings (Admin → আমার জেলা), e.g. { key: 'rank_threshold', value: 10 }.
create table if not exists public.jela_settings (
  key        text        primary key,
  value      jsonb       not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Only the server reads and writes these (with the service key): no public access.
alter table public.jela_candidates enable row level security;
alter table public.jela_lists      enable row level security;
alter table public.jela_reports    enable row level security;
alter table public.jela_settings   enable row level security;
