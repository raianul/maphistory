import { describe, expect, it } from "vitest";
import { DEFAULT_HOME, HOME_SECTION_IDS, frameFor, nextEventDays, normalizeHome, pickInOrder, project, rankDistricts, shapePath, shownSections, simplify } from "../src/lib/home-page";

describe("normalizeHome", () => {
  it("gives the defaults for nothing or junk", () => {
    expect(normalizeHome(null)).toEqual(DEFAULT_HOME);
    expect(normalizeHome("x")).toEqual(DEFAULT_HOME);
    expect(normalizeHome({ sections: "no", collections: 5 })).toEqual(DEFAULT_HOME);
  });

  it("keeps the stored order and switches, drops unknown and repeated sections, adds missing ones at the end", () => {
    const s = normalizeHome({ sections: [{ id: "video", on: false }, { id: "nope" }, { id: "today" }, { id: "video", on: true }] });
    expect(s.sections.slice(0, 2)).toEqual([
      { id: "video", on: false },
      { id: "today", on: true },
    ]);
    expect(s.sections.map((x) => x.id).sort()).toEqual([...HOME_SECTION_IDS].sort());
    expect(shownSections(s)).not.toContain("video");
    expect(shownSections(s)[0]).toBe("today");
  });

  it("keeps only valid, unique slugs, at most the limit", () => {
    const s = normalizeHome({ collections: ["a", "a", "B!", 3, "old-dhaka"], districts: Array.from({ length: 10 }, (_, i) => `d${i}`) });
    expect(s.collections).toEqual(["a", "old-dhaka"]);
    expect(s.districts).toHaveLength(6);
  });
});

describe("pickInOrder", () => {
  const all = [{ slug: "a" }, { slug: "b" }, { slug: "c" }];
  it("takes all in their own order when nothing was chosen", () => expect(pickInOrder(all, null, 2)).toEqual([{ slug: "a" }, { slug: "b" }]));
  it("follows the chosen order and skips ones that are gone", () => expect(pickInOrder(all, ["c", "x", "a"], 5)).toEqual([{ slug: "c" }, { slug: "a" }]));
  it("an empty choice shows none", () => expect(pickInOrder(all, [], 5)).toEqual([]));
});

describe("rankDistricts", () => {
  const rows = [
    { district: "dhaka", views: 10 },
    { district: "sylhet", views: 30 },
    { district: "dhaka", views: 25 },
    { district: null, views: 99 },
    { district: "khulna", views: 1 },
  ];
  it("sums opens per district, most first", () => expect(rankDistricts(rows)).toEqual(["dhaka", "sylhet", "khulna"]));
  it("only the allowed districts, with unopened ones last", () =>
    expect(rankDistricts(rows, new Set(["sylhet", "bandarban", "khulna"]))).toEqual(["sylhet", "khulna", "bandarban"]));
});

describe("nextEventDays", () => {
  const days = ["01-10", "03-26", "12-14", "12-16"];
  it("takes the days after today", () => expect(nextEventDays(days, "12-06", 2)).toEqual(["12-14", "12-16"]));
  it("wraps into next year and skips today", () => expect(nextEventDays(days, "12-14", 3)).toEqual(["12-16", "01-10", "03-26"]));
});

describe("the hero drawing", () => {
  it("simplify keeps the ends and drops points on a straight line", () => {
    const line: [number, number][] = [
      [0, 0],
      [1, 0.001],
      [2, 0],
      [3, 0.001],
      [4, 0],
      [4, 4],
    ];
    const out = simplify(line, 0.01);
    expect(out[0]).toEqual([0, 0]);
    expect(out.at(-1)).toEqual([4, 4]);
    expect(out.length).toBeLessThan(line.length);
  });

  it("projects the box's corners onto the drawing's edges", () => {
    const f = frameFor([88, 20, 93, 27], 500, 0);
    expect(project(f, 88, 27)).toEqual([0, 0]);
    const [x, y] = project(f, 93, 20);
    expect(x).toBeCloseTo(500, 0);
    expect(y).toBeCloseTo(f.h, 0);
  });

  it("draws a polygon as a closed path and leaves out specks", () => {
    const f = frameFor([88, 20, 93, 27], 500, 0);
    const square: [number, number][] = [
      [89, 21],
      [91, 21],
      [91, 23],
      [89, 23],
      [89, 21],
    ];
    const speck: [number, number][] = [
      [90, 22],
      [90.001, 22],
      [90.001, 22.001],
      [90, 22],
    ];
    const d = shapePath({ type: "MultiPolygon", coordinates: [[square], [speck]] }, f);
    expect(d.startsWith("M")).toBe(true);
    expect(d.match(/Z/g)).toHaveLength(1);
  });
});
