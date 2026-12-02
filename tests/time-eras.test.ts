import { describe, expect, it } from "vitest";
import { eraOf, itemsIn, TIME_ERAS, timeRange, type TimeItem } from "../src/lib/time-eras";

const item = (kind: "place" | "event", year: number): TimeItem => ({ kind, slug: `${kind}-${year}`, name: String(year), year, lat: 23.7, lng: 90.4 });

describe("time map eras", () => {
  it("puts every year in exactly one era, at the right edges", () => {
    expect(eraOf(-300)).toBe("ancient");
    expect(eraOf(1203)).toBe("ancient");
    expect(eraOf(1204)).toBe("sultanate");
    expect(eraOf(1576)).toBe("mughal");
    expect(eraOf(1757)).toBe("british");
    expect(eraOf(1946)).toBe("british");
    expect(eraOf(1947)).toBe("pakistan");
    expect(eraOf(1971)).toBe("y1971");
    expect(eraOf(1972)).toBe("bangladesh");
    for (let i = 1; i < TIME_ERAS.length; i++) expect(TIME_ERAS[i].from).toBe(TIME_ERAS[i - 1].to + 1);
  });

  it("filters by era or decade, and by places / events", () => {
    const items = [item("place", 1678), item("place", 1904), item("event", 1905), item("event", 1921), item("event", 1971)];
    expect(timeRange({ era: "british", decade: null })).toEqual([1757, 1946]);
    expect(timeRange({ era: "british", decade: 1900 })).toEqual([1900, 1909]);
    expect(itemsIn(items, { era: "british", decade: null }, "both").map((i) => i.year)).toEqual([1904, 1905, 1921]);
    expect(itemsIn(items, { era: "british", decade: 1900 }, "both").map((i) => i.year)).toEqual([1904, 1905]);
    expect(itemsIn(items, { era: "british", decade: null }, "event").map((i) => i.year)).toEqual([1905, 1921]);
    expect(itemsIn(items, { era: "y1971", decade: null }, "place")).toEqual([]);
  });
});
