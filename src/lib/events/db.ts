/**
 * Historical events in Supabase (admin side). Server-side only: uses the secret key through db(),
 * so every caller must have passed requireAdmin first. Input is validated by lib/events/schema.ts
 * before it gets here.
 */
import { db } from "../db";
import { inRegion } from "../region";
import { nextDays } from "./schedule";
import { publishProblems } from "./schema";
import type { DateFieldsT, EventDate, EventFieldsT, EventListRow, EventSource, EventStatus, HistoricalEvent, PhaseT, SourceFieldsT, StepFieldsT, TimelineStep } from "./schema";

export type { EventListRow };

/** The tables don't exist until the historical_events migration has been run. */
const missingTable = (code?: string) => code === "42P01" || code === "PGRST205";
export const MIGRATION_MISSING = "The historical events table doesn't exist yet: run the historical_events migration in Supabase.";

/** Shown when the story_dates migration hasn't been run (kind, wikidata_id, step dates, dates table). */
export const DATES_MIGRATION_MISSING = "Story dates aren't set up yet: run the story_dates migration (20261124000000_story_dates.sql) in Supabase.";

function fail(error: { code?: string; message: string }): never {
  if (/historical_event_dates|wikidata_id|step_year|step_month|step_day|'kind'/.test(error.message) && (missingTable(error.code) || error.code === "42703" || error.code === "PGRST204")) {
    throw new Error(DATES_MIGRATION_MISSING);
  }
  if (error.code === "23505" && /historical_events_wikidata/.test(error.message)) throw new Error("Another story already has this Wikidata id: add this date to that story instead.");
  if (error.code === "23505" && /historical_event_dates_once/.test(error.message)) throw new Error("This story already has this date.");
  if (missingTable(error.code)) throw new Error(MIGRATION_MISSING);
  if (error.code === "23505") throw new Error("This slug already exists; choose another.");
  if (error.code === "23514") throw new Error(`Data breaks a database rule (${error.message})`);
  throw new Error(`Database: ${error.message}`);
}

export type EventListFilters = {
  q?: string;
  status?: EventStatus;
  month?: number;
  day?: number;
  country?: string;
};


/** Events for the admin list, most recently changed first, with how many sources each has. */
export async function listEvents(f: EventListFilters = {}): Promise<EventListRow[]> {
  let q = db()
    .from("historical_events")
    .select(
      "id,slug,title,status,event_year,event_month,event_day,date_precision,date_label,recurring,place_name,city,country,updated_at,published_at,historical_event_sources(count),historical_event_timeline_steps(count),historical_event_dates(month,day,status)",
    )
    .order("updated_at", { ascending: false })
    .limit(500);
  if (f.status) q = q.eq("status", f.status);
  if (f.month) q = q.eq("event_month", f.month);
  if (f.day) q = q.eq("event_day", f.day);
  if (f.country) q = q.eq("country", f.country.toUpperCase());
  if (f.q?.trim()) {
    // Title, place or city; commas and brackets would break PostgREST's or() syntax.
    const term = f.q.trim().replace(/[,()%*]/g, " ").slice(0, 100);
    q = q.or(`title.ilike.%${term}%,place_name.ilike.%${term}%,city.ilike.%${term}%,slug.ilike.%${term}%`);
  }
  const { data, error } = await q;
  if (error) fail(error);
  type Raw = Omit<EventListRow, "source_count" | "step_count" | "shown_on"> & {
    historical_event_sources: { count: number }[];
    historical_event_timeline_steps: { count: number }[];
    historical_event_dates: { month: number; day: number; status: string }[] | null;
  };
  return (data as unknown as Raw[]).map(({ historical_event_sources, historical_event_timeline_steps, historical_event_dates, ...r }) => ({
    ...r,
    source_count: historical_event_sources[0]?.count ?? 0,
    step_count: historical_event_timeline_steps[0]?.count ?? 0,
    shown_on: (historical_event_dates ?? []).filter((d) => d.status === "published").map(({ month, day }) => ({ month, day })),
  }));
}

export type EventBundle = { event: HistoricalEvent; sources: EventSource[]; steps: TimelineStep[]; dates: EventDate[] };

/** What every admin event route answers with: the whole event and what still blocks publishing. */
export function withProblems(b: EventBundle) {
  return { ...b, problems: publishProblems(b.event, b.sources, b.steps) };
}

/** An event with its sources and its timeline steps (each with the ids of the sources it cites). */
export async function getEvent(id: string): Promise<EventBundle | undefined> {
  const [ev, src, steps, dates] = await Promise.all([
    db().from("historical_events").select("*").eq("id", id).maybeSingle(),
    db().from("historical_event_sources").select("*").eq("event_id", id).order("position").order("created_at"),
    db().from("historical_event_timeline_steps").select("*, historical_event_step_sources(source_id)").eq("event_id", id).order("position"),
    db().from("historical_event_dates").select("*").eq("event_id", id).order("month").order("day").order("year"),
  ]);
  if (ev.error) fail(ev.error);
  if (src.error) fail(src.error);
  if (!ev.data) return undefined;
  // Before the Phase 2 migration there are no steps (and no phases column): carry on without them.
  let stepRows: TimelineStep[] = [];
  if (steps.error) {
    if (!missingTable(steps.error.code)) fail(steps.error);
  } else {
    type Raw = Omit<TimelineStep, "source_ids"> & { historical_event_step_sources: { source_id: string }[] };
    stepRows = (steps.data as Raw[]).map(({ historical_event_step_sources, ...r }) => ({ ...r, source_ids: historical_event_step_sources.map((l) => l.source_id) }));
  }
  // Before the story_dates migration there are no anniversaries (and no kind column): carry on.
  if (dates.error && !missingTable(dates.error.code)) fail(dates.error);
  const event = { phases: [], kind: "event", wikidata_id: null, ...ev.data } as HistoricalEvent;
  return { event, sources: (src.data ?? []) as EventSource[], steps: stepRows, dates: (dates.error ? [] : (dates.data ?? [])) as EventDate[] };
}

export async function createEvent(fields: EventFieldsT, userId: string): Promise<HistoricalEvent> {
  const { data, error } = await db()
    .from("historical_events")
    .insert({ ...fields, status: "draft", created_by: userId, updated_by: userId })
    .select("*")
    .single();
  if (error) fail(error);
  return data as HistoricalEvent;
}

export async function updateEvent(id: string, fields: EventFieldsT, userId: string): Promise<HistoricalEvent> {
  const { data, error } = await db()
    .from("historical_events")
    .update({ ...fields, updated_by: userId })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Event not found");
  return data as HistoricalEvent;
}

/**
 * Changes status. Publishing records the first publication time (kept if republished later).
 * Any status change ends an approval (publish_at), so an unpublished story is never republished by
 * the cron. `userId` null: the scheduled publish (no admin at the keyboard).
 */
export async function setEventStatus(current: HistoricalEvent, to: EventStatus, userId: string | null): Promise<HistoricalEvent> {
  const patch: Record<string, unknown> = { status: to, updated_by: userId };
  if (to === "published" && !current.published_at) patch.published_at = new Date().toISOString();
  // Only when set: before the scheduled_publish migration the column doesn't exist.
  if (current.publish_at) patch.publish_at = null;
  const { data, error } = await db().from("historical_events").update(patch).eq("id", current.id).select("*").single();
  if (error) fail(error);
  return data as HistoricalEvent;
}

// ── Anniversaries ─────────────────────────────────────────────────────────────────────

/** Adds an "On this day" date to a story (a draft until approved or until the story is published). */
export async function addDate(eventId: string, fields: DateFieldsT, userId: string, status: EventDate["status"] = "draft"): Promise<EventDate> {
  const { data, error } = await db()
    .from("historical_event_dates")
    .insert({ ...fields, step_id: fields.step_id ?? null, event_id: eventId, status, created_by: userId })
    .select("*")
    .single();
  if (error) fail(error);
  return data as EventDate;
}

export async function updateDate(eventId: string, dateId: string, patch: Partial<DateFieldsT> & { status?: EventDate["status"] }): Promise<void> {
  const { data, error } = await db().from("historical_event_dates").update(patch).eq("id", dateId).eq("event_id", eventId).select("id").maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Date not found");
}

export async function deleteDate(eventId: string, dateId: string): Promise<void> {
  const { error } = await db().from("historical_event_dates").delete().eq("id", dateId).eq("event_id", eventId);
  if (error) fail(error);
}

/** Publishing a story publishes its draft dates too (the admin reviewed them with it). */
export async function publishDates(eventId: string): Promise<void> {
  const { error } = await db().from("historical_event_dates").update({ status: "published" }).eq("event_id", eventId).eq("status", "draft");
  if (error && !missingTable(error.code)) fail(error);
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await db().from("historical_events").delete().eq("id", id);
  if (error) fail(error);
}

// ── Sources ─────────────────────────────────────────────────────────────────────────────

export async function addSource(eventId: string, fields: SourceFieldsT, userId: string): Promise<EventSource> {
  const { count } = await db().from("historical_event_sources").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  const { data, error } = await db()
    .from("historical_event_sources")
    .insert({ ...fields, event_id: eventId, origin: "editor", position: fields.position ?? count ?? 0, created_by: userId })
    .select("*")
    .single();
  if (error) fail(error);
  return data as EventSource;
}

export async function updateSource(eventId: string, sourceId: string, fields: SourceFieldsT): Promise<EventSource> {
  const { data, error } = await db()
    .from("historical_event_sources")
    .update(fields)
    .eq("id", sourceId)
    .eq("event_id", eventId)
    .select("*")
    .maybeSingle();
  if (error) fail(error);
  if (!data) throw new Error("Source not found");
  return data as EventSource;
}

export async function deleteSource(eventId: string, sourceId: string): Promise<void> {
  const { error } = await db().from("historical_event_sources").delete().eq("id", sourceId).eq("event_id", eventId);
  if (error) fail(error);
}

/** Records that an event changed (used by the status and source routes, so its updated_at moves). */
export async function touchEvent(id: string, userId: string): Promise<void> {
  const { error } = await db().from("historical_events").update({ updated_by: userId }).eq("id", id);
  if (error) fail(error);
}

// ── Phases and timeline steps (Phase 2) ───────────────────────────────────────────────────

export const TIMELINE_MIGRATION_MISSING = "The timeline table doesn't exist yet: run the event_timeline migration in Supabase.";

function failTimeline(error: { code?: string; message: string }): never {
  if (missingTable(error.code) || error.code === "42703" || error.code === "PGRST204") throw new Error(TIMELINE_MIGRATION_MISSING);
  fail(error);
}

/** Replaces the event's phases. Steps whose phase was removed are left without one (the checklist flags them). */
export async function setPhases(eventId: string, phases: PhaseT[], userId: string): Promise<void> {
  const { error } = await db().from("historical_events").update({ phases, updated_by: userId }).eq("id", eventId);
  if (error) failTimeline(error);
  const kept = phases.map((p) => p.id);
  let q = db().from("historical_event_timeline_steps").update({ phase_id: null }).eq("event_id", eventId).not("phase_id", "is", null);
  if (kept.length) q = q.not("phase_id", "in", `(${kept.join(",")})`);
  const res = await q;
  if (res.error) failTimeline(res.error);
}

/** The step's columns (everything but the source links). */
function stepColumns(fields: StepFieldsT): Omit<StepFieldsT, "source_ids"> {
  const rest: Partial<StepFieldsT> = { ...fields };
  delete rest.source_ids;
  return rest as Omit<StepFieldsT, "source_ids">;
}

/** Replaces which sources back a step. Only the event's own sources (the database enforces it too). */
async function setStepSources(eventId: string, stepId: string, sourceIds: string[]): Promise<void> {
  const del = await db().from("historical_event_step_sources").delete().eq("step_id", stepId);
  if (del.error) failTimeline(del.error);
  if (!sourceIds.length) return;
  const ins = await db()
    .from("historical_event_step_sources")
    .insert([...new Set(sourceIds)].map((source_id) => ({ step_id: stepId, source_id, event_id: eventId })));
  if (ins.error) {
    if (ins.error.code === "23503") throw new Error("Can't attach a source that doesn't belong to this event");
    failTimeline(ins.error);
  }
}

/** Adds a step at the end of the timeline. */
export async function addStep(eventId: string, fields: StepFieldsT, userId: string): Promise<void> {
  const { count, error: cErr } = await db().from("historical_event_timeline_steps").select("id", { count: "exact", head: true }).eq("event_id", eventId);
  if (cErr) failTimeline(cErr);
  const { data, error } = await db()
    .from("historical_event_timeline_steps")
    .insert({ ...stepColumns(fields), verified: false, event_id: eventId, position: count ?? 0, created_by: userId, updated_by: userId })
    .select("id")
    .single();
  if (error) failTimeline(error);
  await setStepSources(eventId, data.id, fields.source_ids);
  // Verified only once its sources are linked (the order matters: the link comes first).
  if (fields.verified) {
    const v = await db().from("historical_event_timeline_steps").update({ verified: true }).eq("id", data.id);
    if (v.error) failTimeline(v.error);
  }
}

export async function updateStep(eventId: string, stepId: string, fields: StepFieldsT, userId: string): Promise<void> {
  // Sources first, so a step is never stored as verified without them.
  await setStepSources(eventId, stepId, fields.source_ids);
  const { data, error } = await db()
    .from("historical_event_timeline_steps")
    .update({ ...stepColumns(fields), updated_by: userId })
    .eq("id", stepId)
    .eq("event_id", eventId)
    .select("id")
    .maybeSingle();
  if (error) failTimeline(error);
  if (!data) throw new Error("Step not found");
}

/** Deletes a step and closes the gap in the order (positions stay 0..n-1). */
export async function deleteStep(eventId: string, stepId: string): Promise<void> {
  const { error } = await db().from("historical_event_timeline_steps").delete().eq("id", stepId).eq("event_id", eventId);
  if (error) failTimeline(error);
  const { data, error: e2 } = await db().from("historical_event_timeline_steps").select("id").eq("event_id", eventId).order("position");
  if (e2) failTimeline(e2);
  if (data.length) await reorderSteps(eventId, data.map((r) => r.id));
}

/** Sets the whole order at once (one transaction in the database: positions become 0..n-1). */
export async function reorderSteps(eventId: string, stepIds: string[]): Promise<void> {
  const { error } = await db().rpc("reorder_event_steps", { p_event_id: eventId, p_step_ids: stepIds });
  if (error) {
    if (error.code === "22023") throw new Error("The step list is out of date; reload the page and try again");
    failTimeline(error);
  }
}

export type DayCoverage = { day: number; live: number; drafts: number };

/**
 * A month of "On this day" for the admin's calendar: per day, how many anniversaries visitors see
 * (published dates of published stories, inside the map's region: the public rule) and how many
 * are still drafts (a draft date, or a story not published yet). Archived stories count for nothing.
 * 29 February counts on the 28th in years without one, as visitors see it.
 */
export async function monthCoverage(month: number, year: number): Promise<DayCoverage[]> {
  const { data, error } = await db()
    .from("historical_event_dates")
    .select("month,day,status,historical_events!inner(status,lat,lng)")
    .eq("month", month)
    .neq("historical_events.status", "archived");
  if (error) fail(error);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const out: DayCoverage[] = Array.from({ length: days }, (_, i) => ({ day: i + 1, live: 0, drafts: 0 }));
  type Row = { day: number; status: string; historical_events: { status: string; lat: number | null; lng: number | null } | { status: string; lat: number | null; lng: number | null }[] };
  for (const r of (data ?? []) as unknown as Row[]) {
    const e = Array.isArray(r.historical_events) ? r.historical_events[0] : r.historical_events;
    if (!e) continue;
    const day = month === 2 && r.day === 29 && !leap ? 28 : r.day;
    const slot = out[day - 1];
    if (!slot) continue;
    const shown = r.status === "published" && e.status === "published" && e.lat !== null && e.lng !== null && inRegion(e.lat, e.lng);
    if (shown) slot.live++;
    else if (r.status !== "published" || e.status !== "published") slot.drafts++;
  }
  return out;
}

// ── The week ahead: approving a week of "On this day" at once ─────────────────────────────

export type WeekItem = {
  event_id: string;
  /** The story's title, and that date's own headline. */
  title: string;
  date_title: string;
  year: number;
  status: EventStatus;
  /** When an approved story goes live (null: not approved). */
  publish_at: string | null;
  /** What blocks publishing (empty: ready). */
  problems: string[];
};
export type WeekDay = { year: number; month: number; day: number; items: WeekItem[] };

/**
 * The next `n` days (Bangladesh calendar, today first), each with the stories that show on it:
 * published ones and the drafts waiting for approval. Archived stories are left out.
 */
export async function weekAhead(n = 7, now = new Date()): Promise<WeekDay[]> {
  const days = nextDays(n, now);
  const months = [...new Set(days.map((d) => d.month))];
  const { data, error } = await db()
    .from("historical_event_dates")
    .select("event_id,month,day,year,title,status,historical_events!inner(id,title,status)")
    .in("month", months)
    .neq("historical_events.status", "archived");
  if (error) fail(error);
  type Row = { event_id: string; month: number; day: number; year: number; title: string; status: string; historical_events: { title: string; status: EventStatus } | { title: string; status: EventStatus }[] };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => days.some((d) => d.month === r.month && d.day === r.day));
  // Each story once, for its checklist and approval (a few dozen at most).
  const bundles = new Map<string, EventBundle | undefined>();
  await Promise.all([...new Set(rows.map((r) => r.event_id))].map(async (id) => bundles.set(id, await getEvent(id))));
  return days.map((d) => ({
    ...d,
    items: rows
      .filter((r) => r.month === d.month && r.day === d.day)
      .flatMap((r): WeekItem[] => {
        const b = bundles.get(r.event_id);
        if (!b) return [];
        return [
          {
            event_id: r.event_id,
            title: b.event.title,
            date_title: r.title,
            year: r.year,
            status: b.event.status,
            publish_at: b.event.publish_at ?? null,
            problems: b.event.status === "published" ? [] : publishProblems(b.event, b.sources, b.steps),
          },
        ];
      }),
  }));
}
