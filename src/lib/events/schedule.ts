/**
 * When an approved "On this day" story goes live: 18:00 Bangladesh time on the evening before its
 * date, so it is ready when the day starts in Bangladesh. A daily Vercel cron at 12:00 UTC (18:00
 * Dhaka; on the Hobby plan it can fire any time in that hour) publishes what is due. Pure functions,
 * tested; the database side is lib/events/publish.ts.
 */
import { todayInDhaka, type EventDate, type HistoricalEvent } from "./schema";

/** Bangladesh is UTC+6 all year (no daylight saving). */
const DHAKA_OFFSET_H = 6;
/** The hour (Dhaka time) a story is published on the evening before its date. */
export const PUBLISH_HOUR_DHAKA = 18;

type Ymd = { year: number; month: number; day: number };

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const ordinal = (d: Ymd) => Date.UTC(d.year, d.month - 1, d.day);

/**
 * The next time `month/day` comes round on the Bangladesh calendar, today included. 29 February
 * falls on the 28th in years without one (as "On this day" shows it).
 */
export function nextOccurrence(month: number, day: number, now = new Date()): Ymd {
  const today = todayInDhaka(now);
  for (const year of [today.year, today.year + 1, today.year + 2]) {
    const d = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
    const at = { year, month, day: d };
    if (ordinal(at) >= ordinal(today)) return at;
  }
  /* c8 ignore next */
  throw new Error("unreachable");
}

/** 18:00 Dhaka on the day before `date`. */
export function eveningBefore(date: Ymd): Date {
  return new Date(Date.UTC(date.year, date.month - 1, date.day - 1, PUBLISH_HOUR_DHAKA - DHAKA_OFFSET_H));
}

/**
 * The date a story is scheduled by: its soonest "On this day" date still waiting (a draft date),
 * else its soonest date, else the event's own month and day. Null when it has none.
 */
export function scheduleDate(
  e: Pick<HistoricalEvent, "event_month" | "event_day">,
  dates: Pick<EventDate, "month" | "day" | "status">[],
  now = new Date(),
): Ymd | null {
  const soonest = (list: { month: number; day: number }[]) =>
    list.map((d) => nextOccurrence(d.month, d.day, now)).sort((a, b) => ordinal(a) - ordinal(b))[0] ?? null;
  const drafts = dates.filter((d) => d.status === "draft");
  if (drafts.length) return soonest(drafts);
  if (dates.length) return soonest(dates);
  if (e.event_month && e.event_day) return soonest([{ month: e.event_month, day: e.event_day }]);
  return null;
}

/**
 * When an approved story should go live. `due` means that time has already passed (its date is
 * today, or it is already the evening before): publish it at once instead of waiting a day.
 */
export function publishTime(
  e: Pick<HistoricalEvent, "event_month" | "event_day">,
  dates: Pick<EventDate, "month" | "day" | "status">[],
  now = new Date(),
): { at: Date; date: Ymd; due: boolean } | null {
  const date = scheduleDate(e, dates, now);
  if (!date) return null;
  const at = eveningBefore(date);
  return { at, date, due: at.getTime() <= now.getTime() };
}

/**
 * An approved story that should already be live but isn't: its publish time has passed and it is
 * still unpublished (the scheduled publish didn't run, or the story was blocked when it did).
 */
export function isOverdue(e: { status: string; publish_at?: string | null }, now = new Date()): boolean {
  if (!e.publish_at || e.status === "published" || e.status === "archived") return false;
  const at = Date.parse(e.publish_at);
  return Number.isFinite(at) && at <= now.getTime();
}

/** The next `n` days on the Bangladesh calendar, today first. */
export function nextDays(n: number, now = new Date()): Ymd[] {
  const t = todayInDhaka(now);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(t.year, t.month - 1, t.day + i));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
  });
}
