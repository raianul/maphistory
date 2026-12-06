-- Hand-written search titles and descriptions for chosen pages, keyed by page path
-- ('/place/jagrata-chourangi', '/division/barishal'). A page without a row keeps its usual title.
-- Filled by `pnpm fill-seo` from content/seo-overrides.json, or edited in the Table Editor.
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

create table if not exists public.seo_overrides (
  path        text        primary key,            -- page path, e.g. '/place/ekdala-fort'
  title       text        not null,               -- without " | Place & Past" (added by the site)
  description text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists seo_overrides_touch on public.seo_overrides;
create trigger seo_overrides_touch before update on public.seo_overrides
  for each row execute function public.touch_updated_at();

-- Only the server reads and writes it (no policies: visitors can't).
alter table public.seo_overrides enable row level security;
