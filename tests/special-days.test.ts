import { describe, expect, it } from "vitest";
import { normalizeHome } from "../src/lib/home-page";
import { DEFAULT_SPECIAL_DAYS, normalizeDays, specialDayFor, specialDayToday, youtubeIdOf, type SpecialDay } from "../src/lib/special-days";

const day = (o: Partial<SpecialDay>): SpecialDay => ({ ...DEFAULT_SPECIAL_DAYS[0], ...o });

describe("special days", () => {
  it("finds 14 December among the built-in days", () => {
    expect(specialDayFor({ month: 12, day: 14 })?.id).toBe("martyred-intellectuals-day");
    expect(specialDayFor({ month: 12, day: 13 })).toBeNull();
  });
  it("goes by the date in Dhaka, not UTC", () => {
    expect(specialDayToday(DEFAULT_SPECIAL_DAYS, new Date("2026-12-13T19:00:00Z"))?.id).toBe("martyred-intellectuals-day");
    expect(specialDayToday(DEFAULT_SPECIAL_DAYS, new Date("2026-12-14T18:30:00Z"))).toBeNull();
  });
  it("skips days that are off, and prefers a this-year-only day", () => {
    const days = [day({ id: "a", on: false }), day({ id: "b" }), day({ id: "c", year: 2027 })];
    expect(specialDayFor({ year: 2026, month: 12, day: 14 }, days)?.id).toBe("b");
    expect(specialDayFor({ year: 2027, month: 12, day: 14 }, days)?.id).toBe("c");
    expect(specialDayFor({ year: 2026, month: 12, day: 14 }, [day({ year: 2027 })])).toBeNull();
  });
});

describe("normalizeDays", () => {
  it("uses the built-in days until the admin saves a list", () => {
    expect(normalizeDays(undefined)).toBe(DEFAULT_SPECIAL_DAYS);
    expect(normalizeDays([])).toEqual([]);
    expect(normalizeHome({}).days).toBe(DEFAULT_SPECIAL_DAYS);
  });
  it("drops days without a real date or title, and unsafe links", () => {
    const out = normalizeDays([
      { month: 2, day: 30, title: "x" },
      { month: 2, day: 21, title: "" },
      {
        id: "ekushe",
        month: 2,
        day: 21,
        title: "অমর একুশে",
        links: [{ href: "javascript:alert(1)", label: "bad" }, { href: "//evil.example", label: "bad" }, { href: "/place/shaheed-minar", label: "শহীদ মিনার" }],
        youtubeId: "https://youtu.be/OXH1w6OwWEc",
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].links).toEqual([{ href: "/place/shaheed-minar", label: "শহীদ মিনার" }]);
    expect(out[0].youtubeId).toBe("OXH1w6OwWEc");
    expect(out[0].year).toBeNull();
    expect(out[0].on).toBe(true);
  });
  it("makes ids unique", () => {
    const out = normalizeDays([{ id: "x", month: 1, day: 1, title: "a" }, { id: "x", month: 1, day: 2, title: "b" }]);
    expect(out.map((d) => d.id)).toEqual(["x", "x-2"]);
  });
  it("reads YouTube links and ids", () => {
    expect(youtubeIdOf("https://www.youtube.com/watch?v=OXH1w6OwWEc&t=3")).toBe("OXH1w6OwWEc");
    expect(youtubeIdOf("https://www.youtube.com/shorts/OXH1w6OwWEc")).toBe("OXH1w6OwWEc");
    expect(youtubeIdOf("nope")).toBe("");
  });
});
