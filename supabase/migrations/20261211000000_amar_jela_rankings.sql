-- "আমার জেলা" phase 1b: ❤ likes on lists, and the "জেলার সেরা" ranking.
-- Run once in Supabase, AFTER 20261210000000_amar_jela.sql: SQL Editor → New query → paste → Run.
-- Safe to run again.

-- A list whose likes came in a suspicious burst: its likes stop counting until the admin releases it.
alter table public.jela_lists add column if not exists likes_held boolean not null default false;

-- One ❤ per visitor per list (a visitor is the hashed cookie id, as for lists).
create table if not exists public.jela_list_likes (
  list_id      text        not null references public.jela_lists (id) on delete cascade,
  visitor_hash text        not null check (char_length(visitor_hash) between 16 and 64),
  ip_day_hash  text,
  created_at   timestamptz not null default now(),
  primary key (list_id, visitor_hash)
);
create index if not exists jela_list_likes_ip_day on public.jela_list_likes (ip_day_hash, created_at);
create index if not exists jela_list_likes_recent on public.jela_list_likes (list_id, created_at);
alter table public.jela_list_likes enable row level security;

-- Likes that count: on a public list that isn't held, at least 5 minutes old, and among the first 20
-- of that network/browser that day (more from one signal are silently not counted).
create or replace view public.jela_counted_likes with (security_invoker = true) as
select k.list_id, l.district, k.created_at
from (
  select k.*, row_number() over (partition by k.ip_day_hash order by k.created_at) as n
  from public.jela_list_likes k
) k
join public.jela_lists l on l.id = k.list_id
where l.status = 'public'
  and not l.likes_held
  and k.created_at < now() - interval '5 minutes'
  and (k.ip_day_hash is null or k.n <= 20);

-- Lists that count toward the ranking: public, by visitors (not the team), and among the first 3
-- of their network/browser that day.
create or replace view public.jela_counted_lists with (security_invoker = true) as
select l.id, l.district, l.items
from (
  select l.*, row_number() over (partition by l.ip_day_hash order by l.created_at) as n
  from public.jela_lists l
  where l.status = 'public' and not l.team
) l
where l.ip_day_hash is null or l.n <= 3;

-- "জেলার সেরা": each counted list gives 3, 2 and 1 points to its picks per category. The same
-- suggestion, place, or (for own words) the same text without spaces, adds up.
create or replace view public.jela_rankings with (security_invoker = true) as
with picks as (
  select c.district, k.key as category, p.ord::int as pos, p.value as pick
  from public.jela_counted_lists c
  cross join lateral jsonb_each(c.items) k
  cross join lateral jsonb_array_elements(k.value) with ordinality p(value, ord)
  where p.ord <= 3
)
select
  district,
  category,
  coalesce('c:' || (pick->>'cid'), 'p:' || (pick->>'place'), 'n:' || lower(regexp_replace(pick->>'name', '\s+', '', 'g'))) as item_key,
  mode() within group (order by pick->>'name') as name,
  max(pick->>'place') as place_slug,
  sum(4 - pos)::int as points,
  count(*)::int as lists
from picks
group by 1, 2, 3;

-- Only the server reads these (with the service key).
revoke all on public.jela_counted_likes from anon, authenticated;
revoke all on public.jela_counted_lists from anon, authenticated;
revoke all on public.jela_rankings from anon, authenticated;
