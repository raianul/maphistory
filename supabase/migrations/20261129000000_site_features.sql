-- Feature switches the admin turns on and off (Admin → Settings). A feature with no row here is on.
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

create table if not exists public.site_features (
  key        text        primary key,
  enabled    boolean     not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- Only the server reads and writes it (no policies: visitors can't).
alter table public.site_features enable row level security;
