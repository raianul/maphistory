import { describe, expect, it } from "vitest";
import { SPECIAL_DAYS, specialDayFor, specialDayToday } from "../src/lib/special-days";

describe("special days", () => {
  it("finds 14 December", () => {
    expect(specialDayFor({ month: 12, day: 14 })?.id).toBe("martyred-intellectuals-day");
  });
  it("is empty on an ordinary day", () => {
    expect(specialDayFor({ month: 12, day: 13 })).toBeNull();
  });
  it("goes by the date in Dhaka, not UTC", () => {
    // 13 Dec 19:00 UTC is already 14 Dec 01:00 in Dhaka.
    expect(specialDayToday(new Date("2026-12-13T19:00:00Z"))?.id).toBe("martyred-intellectuals-day");
    // 14 Dec 18:30 UTC is 15 Dec 00:30 in Dhaka.
    expect(specialDayToday(new Date("2026-12-14T18:30:00Z"))).toBeNull();
  });
  it("has one entry per date, each with links", () => {
    const keys = SPECIAL_DAYS.map((d) => `${d.month}-${d.day}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const d of SPECIAL_DAYS) expect(d.links.length).toBeGreaterThan(0);
  });
});
