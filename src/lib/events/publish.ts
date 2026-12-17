/**
 * Publishing a story, the one way: the admin's "Publish as AI-checked" button, approving a story
 * whose time has already come, and the daily scheduled publish all go through here. It makes the
 * story AI-checked and NEVER marks a source or step verified (only a person's own tick does).
 * Server-side only.
 */
import { invalidatePublicEvents } from "./cache";
import { db } from "../db";
import { getEvent, publishDates, setEventStatus, type EventBundle } from "./db";
import { publishTime } from "./schedule";
import { canMove, publishProblems } from "./schema";

export type PublishResult = { ok: true; bundle: EventBundle } | { ok: false; problems: string[] };

/**
 * Publishes a story (its "On this day" dates with it) if its checklist passes. Clears the public
 * cache unless `quiet` (the caller clears it once for a batch).
 */
export async function publishEvent(found: EventBundle, userId: string | null, { quiet = false } = {}): Promise<PublishResult> {
  if (!canMove(found.event.status, "published")) return { ok: false, problems: [`Can't publish a story that is ${found.event.status}`] };
  const problems = publishProblems(found.event, found.sources, found.steps);
  if (problems.length) return { ok: false, problems };
  await publishDates(found.event.id);
  await setEventStatus(found.event, "published", userId);
  if (!quiet) invalidatePublicEvents();
  return { ok: true, bundle: (await getEvent(found.event.id))! };
}

export type ApproveOutcome =
  | { id: string; title: string; outcome: "scheduled"; publish_at: string }
  | { id: string; title: string; outcome: "published" }
  | { id: string; title: string; outcome: "blocked"; problems: string[] }
  | { id: string; title: string; outcome: "skipped"; reason: string };

/**
 * Approves a story: it will be published at 18:00 Dhaka the evening before its date. If that time
 * has already passed (its date is today, or it is that evening already), it is published now.
 */
export async function approveEvent(id: string, userId: string, now = new Date()): Promise<ApproveOutcome> {
  const found = await getEvent(id);
  if (!found) return { id, title: "", outcome: "skipped", reason: "Not found" };
  const { event } = found;
  const title = event.title;
  if (event.status === "published") return { id, title, outcome: "skipped", reason: "Already published" };
  if (event.status === "archived") return { id, title, outcome: "skipped", reason: "Archived" };
  // Checked now as well as at publish time, so a story that can't go live isn't approved silently.
  const problems = publishProblems(event, found.sources, found.steps);
  if (problems.length) return { id, title, outcome: "blocked", problems };
  const when = publishTime(event, found.dates, now);
  if (!when) return { id, title, outcome: "blocked", problems: ["No date to schedule it by (add an On this day date)"] };
  if (when.due) {
    const r = await publishEvent(found, userId, { quiet: true });
    return r.ok ? { id, title, outcome: "published" } : { id, title, outcome: "blocked", problems: r.problems };
  }
  const publish_at = when.at.toISOString();
  const { error } = await db().from("historical_events").update({ publish_at, approved_by: userId, approved_at: now.toISOString() }).eq("id", id);
  if (error) {
    const missing = error.code === "42703" || error.code === "PGRST204";
    throw new Error(missing ? "Scheduling needs the scheduled_publish migration to be run first." : `Database: ${error.message}`);
  }
  return { id, title, outcome: "scheduled", publish_at };
}

/** Withdraws an approval (the story stays as it is, unpublished). */
export async function unapproveEvent(id: string): Promise<void> {
  const { error } = await db().from("historical_events").update({ publish_at: null, approved_by: null, approved_at: null }).eq("id", id).neq("status", "published");
  if (error) throw new Error(`Database: ${error.message}`);
}

/** The statuses an approved story can wait in (anything but published or archived). */
const UNPUBLISHED = ["draft", "research", "review"];

export type OverdueStory = { id: string; title: string; publish_at: string };

/**
 * Approved stories whose publish time has passed but that are still unpublished: the scheduled
 * publish didn't run (for example CRON_SECRET missing), or they were blocked when it did. Oldest first.
 */
export async function overdueApproved(now = new Date()): Promise<OverdueStory[]> {
  const { data, error } = await db()
    .from("historical_events")
    .select("id,title,publish_at")
    .not("publish_at", "is", null)
    .lte("publish_at", now.toISOString())
    .in("status", UNPUBLISHED)
    .order("publish_at")
    .limit(200);
  if (error) throw new Error(`Database: ${error.message}`);
  return (data ?? []) as OverdueStory[];
}

/**
 * The scheduled publish: every approved story whose time has come. A story whose checklist now
 * fails (edited after approval) stays unpublished and keeps its approval, and is reported.
 */
export async function publishDue(
  now = new Date(),
  userId: string | null = null,
): Promise<{ published: string[]; blocked: { id: string; title: string; problems: string[] }[] }> {
  const { data, error } = await db()
    .from("historical_events")
    .select("id")
    .not("publish_at", "is", null)
    .lte("publish_at", now.toISOString())
    .in("status", UNPUBLISHED)
    .limit(200);
  if (error) throw new Error(`Database: ${error.message}`);
  const published: string[] = [];
  const blocked: { id: string; title: string; problems: string[] }[] = [];
  for (const { id } of (data ?? []) as { id: string }[]) {
    const found = await getEvent(id);
    if (!found) continue;
    const r = await publishEvent(found, userId, { quiet: true });
    if (r.ok) published.push(found.event.slug);
    else blocked.push({ id, title: found.event.title, problems: r.problems });
  }
  if (published.length) invalidatePublicEvents();
  return { published, blocked };
}
