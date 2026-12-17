/** Scheduled publishing: when an approved "On this day" story goes live (18:00 Dhaka, the evening before). */
import { describe, expect, it } from "vitest";
import { eveningBefore, isOverdue, nextDays, nextOccurrence, publishTime, scheduleDate } from "../src/lib/events/schedule";

// 7 Dec 2026, 10:00 in Dhaka (04:00 UTC).
const now = new Date("2026-12-07T04:00:00Z");
const ev = { event_month: null, event_day: null };

describe("nextOccurrence", () => {
  it("today counts", () => expect(nextOccurrence(12, 7, now)).toEqual({ year: 2026, month: 12, day: 7 }));
  it("a passed date comes next year", () => expect(nextOccurrence(12, 6, now)).toEqual({ year: 2027, month: 12, day: 6 }));
  it("uses the Dhaka date, not UTC (19:00 UTC on 6 Dec is already 7 Dec in Dhaka)", () =>
    expect(nextOccurrence(12, 6, new Date("2026-12-06T19:00:00Z"))).toEqual({ year: 2027, month: 12, day: 6 }));
  it("29 February falls on the 28th in other years", () => expect(nextOccurrence(2, 29, now)).toEqual({ year: 2027, month: 2, day: 28 }));
});

describe("eveningBefore", () => {
  it("is 18:00 Dhaka (12:00 UTC) the day before", () => expect(eveningBefore({ year: 2026, month: 12, day: 16 }).toISOString()).toBe("2026-12-15T12:00:00.000Z"));
  it("crosses month and year ends", () => expect(eveningBefore({ year: 2027, month: 1, day: 1 }).toISOString()).toBe("2026-12-31T12:00:00.000Z"));
});

describe("scheduleDate", () => {
  it("the soonest draft date wins", () =>
    expect(scheduleDate(ev, [{ month: 3, day: 26, status: "draft" }, { month: 12, day: 16, status: "draft" }, { month: 12, day: 10, status: "published" }], now)).toEqual({ year: 2026, month: 12, day: 16 }));
  it("falls back to any date, then the event's own day", () => {
    expect(scheduleDate(ev, [{ month: 12, day: 10, status: "published" }], now)).toEqual({ year: 2026, month: 12, day: 10 });
    expect(scheduleDate({ event_month: 12, event_day: 14 }, [], now)).toEqual({ year: 2026, month: 12, day: 14 });
  });
  it("no date: nothing to schedule by", () => expect(scheduleDate(ev, [], now)).toBeNull());
});

describe("publishTime", () => {
  it("a date next week waits for its evening before", () => {
    const t = publishTime(ev, [{ month: 12, day: 14, status: "draft" }], now)!;
    expect(t.at.toISOString()).toBe("2026-12-13T12:00:00.000Z");
    expect(t.due).toBe(false);
  });
  it("tomorrow's story is due once it is 18:00 in Dhaka today", () => {
    expect(publishTime(ev, [{ month: 12, day: 8, status: "draft" }], now)!.due).toBe(false);
    expect(publishTime(ev, [{ month: 12, day: 8, status: "draft" }], new Date("2026-12-07T12:00:00Z"))!.due).toBe(true);
  });
  it("today's story is due at once (starting today)", () => expect(publishTime(ev, [{ month: 12, day: 7, status: "draft" }], now)!.due).toBe(true));
});

describe("nextDays", () => {
  it("seven Dhaka days from today, across the year end", () => {
    const d = nextDays(7, new Date("2026-12-28T20:00:00Z")); // 29 Dec in Dhaka
    expect(d[0]).toEqual({ year: 2026, month: 12, day: 29 });
    expect(d[6]).toEqual({ year: 2027, month: 1, day: 4 });
  });
});

describe("the 6 pm Dhaka cutoff", () => {
  // 15 Dec stories: due 18:00 Dhaka on 14 Dec = 12:00 UTC.
  const d15 = [{ month: 12, day: 15, status: "draft" as const }];
  it("one minute before 6 pm Dhaka the evening before: not due yet", () =>
    expect(publishTime(ev, d15, new Date("2026-12-14T11:59:00Z"))!.due).toBe(false));
  it("at 6 pm Dhaka exactly: due", () => expect(publishTime(ev, d15, new Date("2026-12-14T12:00:00Z"))!.due).toBe(true));
  it("publishes at 12:00 UTC, which is 18:00 in Dhaka", () =>
    expect(publishTime(ev, d15, new Date("2026-12-10T10:29:34Z"))!.at.toISOString()).toBe("2026-12-14T12:00:00.000Z"));
});

describe("isOverdue", () => {
  const now = new Date("2026-12-17T06:37:00Z");
  it("a stuck story (approved for 15 Dec, still a draft on 17 Dec) is overdue", () =>
    expect(isOverdue({ status: "draft", publish_at: "2026-12-14T12:00:00+00:00" }, now)).toBe(true));
  it("tonight's approved story isn't overdue yet", () => expect(isOverdue({ status: "draft", publish_at: "2026-12-17T12:00:00+00:00" }, now)).toBe(false));
  it("published, archived or not approved: never overdue", () => {
    expect(isOverdue({ status: "published", publish_at: "2026-12-14T12:00:00Z" }, now)).toBe(false);
    expect(isOverdue({ status: "archived", publish_at: "2026-12-14T12:00:00Z" }, now)).toBe(false);
    expect(isOverdue({ status: "draft", publish_at: null }, now)).toBe(false);
    expect(isOverdue({ status: "draft" }, now)).toBe(false);
  });
  it("research and review stories count too", () => expect(isOverdue({ status: "review", publish_at: "2026-12-15T12:00:00Z" }, now)).toBe(true));
});
