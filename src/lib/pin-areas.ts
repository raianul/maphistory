/**
 * How many pins each division and district has, for the area map (the pins themselves load only
 * for the district shown, or from city zoom). Only counts (a few hundred bytes however many places
 * there are), read from the database at most every ten minutes. Server-side only.
 */
import { unstable_cache } from "next/cache";
import { DISTRICTS } from "./bd-areas";
import { districtAt } from "./bd-area-shapes";
import { db } from "./db";

export type AreaCounts = { divisions: Record<string, number>; districts: Record<string, number> };

/** Counts points per district, and per division (the sum of its districts). Points outside every district aren't counted. */
export function countByArea(points: { lat: number; lng: number }[]): AreaCounts {
  const divisionOf = new Map(DISTRICTS.map((d) => [d.slug, d.division]));
  const out: AreaCounts = { divisions: {}, districts: {} };
  for (const p of points) {
    const district = districtAt(p.lat, p.lng);
    if (!district) continue;
    const division = divisionOf.get(district)!;
    out.districts[district] = (out.districts[district] ?? 0) + 1;
    out.divisions[division] = (out.divisions[division] ?? 0) + 1;
  }
  return out;
}

async function load(): Promise<AreaCounts> {
  const { data, error } = await db().from("stories").select("lat,lng").eq("show_on_map", true).in("status", ["verified", "ai"]).limit(50000);
  // Before the show_on_map migration: no pins, nothing to count.
  if (error?.code === "42703" || error?.code === "PGRST204") return { divisions: {}, districts: {} };
  if (error) throw new Error(`Database: ${error.message}`);
  return countByArea((data ?? []) as { lat: number; lng: number }[]);
}

export const areaCounts = unstable_cache(load, ["area-counts-v1"], { revalidate: 600 });
