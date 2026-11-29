/**
 * Each saved place's district and division (stories.district / stories.division), so the map counts
 * and lists a district's places with a plain query instead of testing every pin against the shapes.
 * Set when a place is saved or its pin moves; places saved before the migration (or by an older
 * deploy) are filled in by fillMissingAreas. Server-side only.
 */
import { areaColumns } from "./bd-area-shapes";
import { db, missingAreaColumn } from "./db";

/** Rows per page (Supabase answers at most 1000) and ids per update (they go in the URL). */
const PAGE = 1000;
const IDS_PER_UPDATE = 150;

/**
 * Fills in the district and division of every place that has none yet. Usually nothing to do (one
 * small query). Returns how many were filled, or -1 before the migration.
 */
export async function fillMissingAreas(): Promise<number> {
  let filled = 0;
  for (let round = 0; round < 50; round++) {
    const { data, error } = await db().from("stories").select("id,lat,lng").is("district", null).limit(PAGE);
    if (missingAreaColumn(error?.code)) return -1;
    if (error) throw new Error(`Database: ${error.message}`);
    if (!data?.length) break;
    // One update per district (at most 65 groups), in slices of ids.
    const groups = new Map<string, { cols: { district: string; division: string }; ids: string[] }>();
    for (const r of data as { id: string; lat: number; lng: number }[]) {
      const cols = areaColumns(r.lat, r.lng);
      const g = groups.get(cols.district) ?? { cols, ids: [] };
      g.ids.push(r.id);
      groups.set(cols.district, g);
    }
    for (const { cols, ids } of groups.values()) {
      for (let i = 0; i < ids.length; i += IDS_PER_UPDATE) {
        const { error: e } = await db().from("stories").update(cols).in("id", ids.slice(i, i + IDS_PER_UPDATE));
        if (e) throw new Error(`Database: ${e.message}`);
      }
    }
    filled += data.length;
    if (data.length < PAGE) break;
  }
  if (filled) console.log(`place areas: filled in ${filled} place(s)`);
  return filled;
}
