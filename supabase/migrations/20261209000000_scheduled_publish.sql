-- Scheduled publishing for "On this day" stories.
--
-- An admin approves a story (one at a time, or a whole week at once) and it gets a publish time:
-- 18:00 Bangladesh time on the evening before its date. A daily Vercel cron (/api/cron/publish,
-- 12:00 UTC = 18:00 Dhaka) publishes every approved story whose time has come. Publishing this way
-- makes a story AI-checked like the admin's own button: it never marks a source or step verified.
--
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again.

alter table public.historical_events
  add column if not exists publish_at   timestamptz,                                          -- approved: publish at (or after) this time
  add column if not exists approved_by  uuid references auth.users (id) on delete set null,   -- who approved it
  add column if not exists approved_at  timestamptz;

comment on column public.historical_events.publish_at is
  'Approved for publishing: the daily cron publishes the story (as AI-checked, never verified) once this time has passed. Null: not approved.';

-- The cron's lookup: approved stories not published yet.
create index if not exists historical_events_scheduled
  on public.historical_events (publish_at)
  where publish_at is not null and status not in ('published', 'archived');
