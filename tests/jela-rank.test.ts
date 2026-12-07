import { describe, expect, it } from "vitest";
import { groupRanking, monthStartDhaka, topIds } from "../src/lib/jela/rank";

describe("জেলার সেরা", () => {
  const rows = [
    { category: "food", name: "রসমালাই", place_slug: null, points: 30, lists: 12 },
    { category: "food", name: "ভাপা পিঠা", place_slug: null, points: 9, lists: 5 },
    { category: "food", name: "খেজুর রসের পিঠা", place_slug: null, points: 9, lists: 7 },
    { category: "place", name: "শালবন বিহার", place_slug: "shalban-vihara", points: 20, lists: 8 },
    ...Array.from({ length: 7 }, (_, i) => ({ category: "craft", name: `কারুকাজ ${i}`, place_slug: null, points: 10 - i, lists: 1 })),
  ];

  it("groups by category in the fixed order, most points first, ties to the one more people picked", () => {
    const g = groupRanking(rows);
    expect(Object.keys(g)).toEqual(["place", "food", "craft"]);
    expect(g.food!.map((r) => r.name)).toEqual(["রসমালাই", "খেজুর রসের পিঠা", "ভাপা পিঠা"]);
    expect(g.place![0]).toEqual({ name: "শালবন বিহার", place: "shalban-vihara", points: 20, lists: 8 });
  });

  it("shows the top 5 per category", () => {
    expect(groupRanking(rows).craft).toHaveLength(5);
  });
});

describe("likes", () => {
  it("orders lists by likes and leaves out those under the minimum", () => {
    const counts = new Map([
      ["b", 4],
      ["a", 4],
      ["c", 9],
      ["d", 1],
    ]);
    expect(topIds(counts, 3)).toEqual(["c", "a", "b"]);
    expect(topIds(counts, 10, 3)).toEqual(["c", "a", "b"]);
    expect(topIds(new Map(), 1, 3)).toEqual([]);
  });

  it("starts the month at midnight in Dhaka", () => {
    // 1 Dec, 03:00 in Dhaka is still 30 Nov in UTC: the month is December.
    expect(monthStartDhaka(new Date("2026-11-30T21:00:00Z"))).toBe("2026-11-30T18:00:00.000Z");
    expect(monthStartDhaka(new Date("2026-12-15T10:00:00Z"))).toBe("2026-11-30T18:00:00.000Z");
    // 30 Nov, 23:00 in Dhaka: still November.
    expect(monthStartDhaka(new Date("2026-11-30T17:00:00Z"))).toBe("2026-10-31T18:00:00.000Z");
  });
});
