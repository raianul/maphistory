-- AI transparency: publishing a story makes it "AI-checked", never "verified".
--
-- Until this change the admin's "Verify and publish" button set verified = true on every source
-- and timeline step of the story it published. From now on only a person's own "verified" tick on a
-- source or step sets it; a published story shows "✦ AI দিয়ে যাচাই" (AI-checked) to visitors unless a
-- person has verified every source and step by hand. No new columns: a story counts as AI-checked
-- once it has been published (published_at is set).
--
-- This file only corrects the old data. The button marked everything verified, so the existing
-- ticks on published stories can't be told apart from real human checks: clear them all, and
-- re-tick by hand only what a person has actually checked. Stories never published are untouched.
--
-- Run once in Supabase: SQL Editor → New query → paste → Run. Safe to run again (it only clears
-- ticks; run it BEFORE re-ticking anything by hand, or those ticks are cleared too).

begin;

comment on column public.historical_event_sources.verified is
  'Set only by a person who opened and checked this source (never by publishing; publishing makes the story AI-checked).';
comment on column public.historical_event_timeline_steps.verified is
  'Set only by a person who checked this step against its sources (never by publishing; publishing makes the story AI-checked).';

update public.historical_event_sources s
   set verified = false
  from public.historical_events e
 where e.id = s.event_id
   and e.published_at is not null
   and s.verified;

update public.historical_event_timeline_steps st
   set verified = false
  from public.historical_events e
 where e.id = st.event_id
   and e.published_at is not null
   and st.verified;

commit;
