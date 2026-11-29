/**
 * How many pins each division and district has, for the area map (the pins themselves load only
 * for the district shown, or from city zoom). Only counts (a few hundred bytes however many places
 * there are), read from the database at most every ten minutes. Each place carries its district
 * (stories.district, place-area.ts), so the database counts them; before that migration, every pin
 * is read and tested against the shapes here. Server-side only.
 */
import { unstable_cache } from "next/cache";
import { DISTRICTS } from "./bd-areas";
import { districtAt } from "./bd-area-shapes";
import { db } from "./db";
import { fillMissingAreas } from "./place-area";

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

/** Rows per request: Supabase answers at most 1000 however high the limit, so the pins are read page by page. */
const PAGE = 1000;
/** A stop, should something go wrong with the paging (50,000 pins). */
const MAX_PAGES = 50;

/** Per-district counts from the database, divisions summed from them. */
export function sumByDivision(rows: { district: string; n: number }[]): AreaCounts {
  const divisionOf = new Map(DISTRICTS.map((d) => [d.slug, d.division]));
  const out: AreaCounts = { divisions: {}, districts: {} };
  for (const { district, n } of rows) {
    const division = divisionOf.get(district);
    if (!division || !n) continue;
    out.districts[district] = (out.districts[district] ?? 0) + n;
    out.divisions[division] = (out.divisions[division] ?? 0) + n;
  }
  return out;
}

async function load(): Promise<AreaCounts> {
  // Places that have no district yet (saved before the migration) get theirs first.
  if ((await fillMissingAreas()) >= 0) {
    const { data, error } = await db().rpc("area_counts");
    if (!error) return sumByDivision(((data ?? []) as { district: string; n: number | string }[]).map((r) => ({ district: r.district, n: Number(r.n) })));
    console.error("area_counts:", error.message);
  }
  return loadByShapes();
}

/** Before the story_areas migration: every pin, read page by page, tested against the shapes. */
async function loadByShapes(): Promise<AreaCounts> {
  const points: { lat: number; lng: number }[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data, error } = await db()
      .from("stories")
      .select("lat,lng")
      .eq("show_on_map", true)
      .in("status", ["verified", "ai"])
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    // Before the show_on_map migration: no pins, nothing to count.
    if (error?.code === "42703" || error?.code === "PGRST204") return { divisions: {}, districts: {} };
    if (error) throw new Error(`Database: ${error.message}`);
    points.push(...((data ?? []) as { lat: number; lng: number }[]));
    if ((data?.length ?? 0) < PAGE) break;
  }
  return countByArea(points);
}

export const areaCounts = unstable_cache(load, ["area-counts-v3"], { revalidate: 600 });
