import { describe, expect, it } from "vitest";
import { areaFromPath, areaStoryTarget, DISTRICTS, DIVISIONS, districtsOf, isAreaStory } from "../src/lib/bd-areas";
import { AREA_SHAPES, areaColumns, districtAt } from "../src/lib/bd-area-shapes";
import { countByArea, sumByDivision } from "../src/lib/pin-areas";

describe("divisions and districts", () => {
  it("has all 8 divisions and 64 districts, each district in a division", () => {
    expect(DIVISIONS).toHaveLength(8);
    expect(DISTRICTS).toHaveLength(64);
    expect(DIVISIONS.reduce((n, d) => n + districtsOf(d.slug).length, 0)).toBe(64);
    expect(districtsOf("mymensingh").map((d) => d.slug).sort()).toEqual(["jamalpur", "mymensingh", "netrokona", "sherpur"]);
    expect(AREA_SHAPES.features).toHaveLength(72);
  });

  it("finds the district a place is in", () => {
    expect(districtAt(23.7086, 90.4061)).toBe("dhaka"); // Ahsan Manzil
    expect(districtAt(23.9999, 90.4203)).toBe("gazipur");
    expect(districtAt(22.3569, 91.7832)).toBe("chattogram");
    expect(districtAt(24.8949, 91.8687)).toBe("sylhet");
    expect(districtAt(20.6273, 92.3228)).toBe("coxs-bazar"); // St Martin's Island
    expect(districtAt(27, 88)).toBeUndefined();
  });

  it("each label point is inside its own district", () => {
    for (const d of DISTRICTS) expect(districtAt(d.label[1], d.label[0]), d.slug).toBe(d.slug);
  });

  it("counts places per district and division", () => {
    const c = countByArea([
      { lat: 23.7086, lng: 90.4061 },
      { lat: 23.9999, lng: 90.4203 },
      { lat: 22.3569, lng: 91.7832 },
      { lat: 27, lng: 88 },
    ]);
    expect(c.districts).toEqual({ dhaka: 1, gazipur: 1, chattogram: 1 });
    expect(c.divisions).toEqual({ dhaka: 2, chattogram: 1 });
  });

  it("reads page addresses and builds the fixed area stories", () => {
    expect(areaFromPath("/division/dhaka")).toEqual({ level: "division", slug: "dhaka" });
    expect(areaFromPath("/district/coxs-bazar")).toEqual({ level: "district", slug: "coxs-bazar" });
    expect(areaFromPath("/district/atlantis")).toBeNull();
    const t = areaStoryTarget("district", "gazipur")!;
    expect(t.name).toBe("গাজীপুর জেলা");
    expect(isAreaStory(t)).toBe(true);
    expect(isAreaStory({ ...t, lat: t.lat + 0.1 })).toBe(false);
    expect(isAreaStory({ ...t, kind: "city" })).toBe(false);
  });
});

describe("stored areas", () => {
  it("a point's district and division columns; '' outside Bangladesh", () => {
    expect(areaColumns(23.9999, 90.4203)).toEqual({ district: "gazipur", division: "dhaka" });
    expect(areaColumns(26.3354, 88.5517)).toEqual({ district: "panchagarh", division: "rangpur" });
    expect(areaColumns(28.6139, 77.209)).toEqual({ district: "", division: "" });
  });

  it("divisions are the sum of their districts' counts", () => {
    const c = sumByDivision([
      { district: "gazipur", n: 3 },
      { district: "dhaka", n: 2 },
      { district: "panchagarh", n: 4 },
      { district: "nowhere", n: 9 },
    ]);
    expect(c.districts).toEqual({ gazipur: 3, dhaka: 2, panchagarh: 4 });
    expect(c.divisions).toEqual({ dhaka: 5, rangpur: 4 });
  });
});
