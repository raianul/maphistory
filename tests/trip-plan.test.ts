import { describe, expect, it } from "vitest";
import { bnMinutes, buildPlan, directionsUrl, legBetween, orderStops, type TripPlace } from "../src/lib/trip-plan";

// Around Bagerhat: one degree of latitude is ~111 km, so 0.01° ≈ 1.1 km.
const place = (slug: string, lat: number, lng: number, tier: TripPlace["tier"], rank: number, visit_min = 60): TripPlace => ({
  slug,
  name: slug,
  label: slug,
  lat,
  lng,
  tier,
  rank,
  visit_min,
  why_bn: "",
});

describe("district trip plan", () => {
  it("walks short hops and rides longer ones", () => {
    expect(legBetween({ lat: 22.674, lng: 89.741 }, { lat: 22.677, lng: 89.741 }).walk).toBe(true);
    const ride = legBetween({ lat: 22.674, lng: 89.741 }, { lat: 22.674, lng: 89.771 });
    expect(ride.walk).toBe(false);
    expect(ride.minutes).toBeGreaterThanOrEqual(10);
  });

  it("orders stops so close places follow each other (A, E, then B, C far away)", () => {
    const A = place("A", 22.674, 89.741, "must", 1);
    const B = place("B", 22.674, 89.9, "must", 2);
    const C = place("C", 22.674, 89.95, "must", 3);
    const E = place("E", 22.676, 89.742, "must", 4);
    const route = orderStops([B, A, C, E]).map((p) => p.slug);
    // Either direction is the same walk: A and E side by side, B before C.
    expect([route.join(""), [...route].reverse().join("")]).toContain("AEBC");
  });

  it("drops the least important must-see when time is short, and keeps one always", () => {
    const A = place("A", 22.674, 89.741, "must", 1, 60);
    const B = place("B", 22.674, 89.771, "must", 2, 60);
    const C = place("C", 22.9, 89.9, "must", 3, 90);
    const plan = buildPlan([A, B, C], "short");
    expect(plan.stops.map((s) => s.place.slug).sort()).toEqual(["A", "B"]);
    expect(plan.dropped.map((p) => p.slug)).toEqual(["C"]);
    expect(plan.total_min).toBeLessThanOrEqual(150);
    expect(buildPlan([place("X", 22.6, 89.7, "must", 1, 400)], "short").stops).toHaveLength(1);
  });

  it("offers a nearby place as a detour when it doesn't fit, with its extra time", () => {
    // 60 + 60 + the ride between them fits 2½ hours; E's 20 minutes more doesn't.
    const A = place("A", 22.674, 89.741, "must", 1, 60);
    const B = place("B", 22.674, 89.771, "must", 2, 60);
    const E = place("E", 22.6755, 89.7415, "nice", 3, 20); // across the road from A
    const far = place("F", 22.4, 89.6, "extra", 4, 120);
    const plan = buildPlan([A, B, E, far], "short");
    expect(plan.stops.map((s) => s.place.slug).sort()).toEqual(["A", "B"]);
    const a = plan.stops.find((s) => s.place.slug === "A")!;
    expect(a.detours.map((d) => d.place.slug)).toEqual(["E"]);
    expect(a.detours[0].leg.walk).toBe(true);
    expect(a.detours[0].extra_min).toBe(20 + 2 * a.detours[0].leg.minutes);
    expect(plan.more.map((m) => m.place.slug)).toEqual(["F"]);
  });

  it("adds the other places as stops when there is time, and splits two days", () => {
    const ps = [
      place("A", 22.674, 89.741, "must", 1, 120),
      place("B", 22.674, 89.771, "must", 2, 90),
      place("E", 22.6755, 89.7415, "nice", 3, 30),
      place("F", 22.4, 89.6, "extra", 4, 180),
      place("G", 22.41, 89.61, "nice", 5, 180),
    ];
    const day = buildPlan(ps, "day");
    expect(day.stops.map((s) => s.place.slug)).toContain("E");
    const two = buildPlan(ps, "two");
    expect(two.stops).toHaveLength(5);
    expect(two.days).toBe(2);
    expect(new Set(two.stops.map((s) => s.day))).toEqual(new Set([1, 2]));
  });

  it("starts from the visitor when a start is given", () => {
    const A = place("A", 22.674, 89.741, "must", 1);
    const B = place("B", 22.674, 89.9, "must", 2);
    const plan = buildPlan([A, B], "day", { lat: 22.674, lng: 89.95 });
    expect(plan.stops.map((s) => s.place.slug)).toEqual(["B", "A"]);
    expect(plan.stops[0].legIn).not.toBeNull();
  });

  it("formats times and the Google Maps route", () => {
    expect(bnMinutes(40)).toBe("৪০ মিনিট");
    expect(bnMinutes(60)).toBe("১ ঘণ্টা");
    expect(bnMinutes(150)).toBe("২.৫ ঘণ্টা");
    const url = directionsUrl([
      { lat: 1, lng: 2 },
      { lat: 3, lng: 4 },
      { lat: 5, lng: 6 },
    ])!;
    expect(url).toContain("origin=1.000000%2C2.000000");
    expect(url).toContain("destination=5.000000%2C6.000000");
    expect(url).toContain("waypoints=3.000000%2C4.000000");
  });
});
