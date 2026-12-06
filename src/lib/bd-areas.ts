/**
 * Bangladesh's 8 divisions (বিভাগ) and 64 districts (জেলা): names, page addresses, which division
 * each district is in, a label point inside each, and its bounding box. Client-safe and small; the
 * shapes themselves are in bd-area-shapes.ts (loaded only where they are drawn or tested against).
 *
 * Source: geoBoundaries (gbOpen BGD ADM2, 2020: Bangladesh Bureau of Statistics and OCHA ROAP,
 * CC BY 3.0 IGO). The 64 districts were simplified with mapshaper (`-simplify 14% keep-shapes`,
 * 4 decimals); islands over 1 km² that this dropped (St Martin's, the Sundarbans and Bhola chars)
 * were added back, each simplified on its own (Douglas–Peucker, 0.002°). The 8 divisions were
 * dissolved from the districts, so their borders match exactly. Label points: mapshaper
 * `-points inner`. Names and spellings (current official English, e.g. Chattogram, Cumilla,
 * Jashore) are ours.
 */
import data from "../data/bd-areas.json";

export type AreaLevel = "division" | "district";

export type Division = { slug: string; name_bn: string; name_en: string; label: [number, number]; bbox: [number, number, number, number] };
export type District = Division & { division: string };

export const DIVISIONS = data.divisions as Division[];
export const DISTRICTS = data.districts as District[];

/** Credit line for the boundaries (CC BY 3.0 IGO asks for it). */
export const AREA_CREDIT = 'Boundaries: <a href="https://www.geoboundaries.org" target="_blank" rel="noreferrer">BBS, OCHA (geoBoundaries)</a>';

const divisionBySlug = new Map(DIVISIONS.map((d) => [d.slug, d]));
const districtBySlug = new Map(DISTRICTS.map((d) => [d.slug, d]));

export const getDivision = (slug: string | null | undefined) => (slug ? divisionBySlug.get(slug) : undefined);
export const getDistrict = (slug: string | null | undefined) => (slug ? districtBySlug.get(slug) : undefined);

/** A division's districts, by Bangla name. */
export function districtsOf(division: string): District[] {
  return DISTRICTS.filter((d) => d.division === division).sort((a, b) => a.name_bn.localeCompare(b.name_bn, "bn"));
}

/** "ঢাকা বিভাগ", "গাজীপুর জেলা". */
export const areaTitle = (level: AreaLevel, a: Division) => `${a.name_bn} ${level === "division" ? "বিভাগ" : "জেলা"}`;

/** The page of a division or district. */
export const areaPath = (level: AreaLevel, slug: string) => `/${level}/${slug}`;

/** A division's or district's page from an address ("/division/dhaka", "/district/gazipur"). */
export function areaFromPath(path: string): { level: AreaLevel; slug: string } | null {
  const m = path.match(/^\/(division|district)\/([a-z-]+)\/?$/);
  if (!m) return null;
  const level = m[1] as AreaLevel;
  return (level === "division" ? getDivision(m[2]) : getDistrict(m[2])) ? { level, slug: m[2] } : null;
}

/** A district's visit plan: /district/<slug>/trip. */
export const tripPath = (slug: string) => `/district/${slug}/trip`;

/** The district of a visit plan's address ("/district/bagerhat/trip"), or null. */
export function tripFromPath(path: string): { level: "district"; slug: string } | null {
  const m = path.match(/^\/district\/([a-z-]+)\/trip\/?$/);
  return m && getDistrict(m[1]) ? { level: "district", slug: m[1] } : null;
}

/**
 * The story a division or district opens: always the same name, kind and spot, so it is written
 * once, saved, and found again by the usual lookup (like a pin's story).
 */
export function areaStoryTarget(level: AreaLevel, slug: string): { name: string; lat: number; lng: number; kind: AreaLevel } | null {
  const a = level === "division" ? getDivision(slug) : getDistrict(slug);
  if (!a) return null;
  return { name: areaTitle(level, a), lat: a.label[1], lng: a.label[0], kind: level };
}

/** Whether a story request is exactly one of the 72 area stories (these have their own, fixed budget). */
export function isAreaStory(t: { name: string; lat: number; lng: number; kind?: string }): boolean {
  if (t.kind !== "division" && t.kind !== "district") return false;
  const list = t.kind === "division" ? DIVISIONS : DISTRICTS;
  return list.some((a) => areaTitle(t.kind as AreaLevel, a) === t.name && a.label[1] === t.lat && a.label[0] === t.lng);
}

/** A bounding box as MapLibre's [[west, south], [east, north]]. */
export const boundsOf = (a: Division): [[number, number], [number, number]] => [
  [a.bbox[0], a.bbox[1]],
  [a.bbox[2], a.bbox[3]],
];
