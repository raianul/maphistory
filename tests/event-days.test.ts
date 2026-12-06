import { describe, expect, it } from "vitest";
import { dayLabel, dayPath, nearDays, parseDay } from "../src/lib/events/days";
import { tripFromPath } from "../src/lib/bd-areas";

describe("day pages", () => {
  it("accepts only real days of the year", () => {
    expect(parseDay("12-14")).toEqual({ month: 12, day: 14 });
    expect(parseDay("02-29")).toEqual({ month: 2, day: 29 });
    expect(parseDay("02-30")).toBeNull();
    expect(parseDay("13-01")).toBeNull();
    expect(parseDay("1-14")).toBeNull();
  });

  it("labels and links days in Bangla", () => {
    expect(dayLabel("12-14")).toBe("১৪ ডিসেম্বর");
    expect(dayLabel("03-26")).toBe("২৬ মার্চ");
    expect(dayPath("03-26")).toBe("/on-this-day/03-26");
  });

  it("moves through the year, 29 February and New Year included", () => {
    expect(nearDays("03-01")).toEqual({ prev: "02-29", next: "03-02" });
    expect(nearDays("12-31").next).toBe("01-01");
    expect(nearDays("01-01").prev).toBe("12-31");
  });

  it("knows a visit plan's address", () => {
    expect(tripFromPath("/district/bagerhat/trip")).toEqual({ level: "district", slug: "bagerhat" });
    expect(tripFromPath("/district/nowhere/trip")).toBeNull();
    expect(tripFromPath("/district/bagerhat")).toBeNull();
  });
});
