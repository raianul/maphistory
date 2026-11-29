/**
 * The shapes of Bangladesh's divisions and districts (see bd-areas.ts for where they come from),
 * and which district a point is in. About 175 KB (50 KB compressed): the server uses it for counts
 * and a district's pins; the map loads it on its own, only when it draws the areas.
 */
import shapes from "../data/bd-area-shapes.json";
import { DISTRICTS, getDistrict, type AreaLevel } from "./bd-areas";

type Ring = [number, number][];
type Geometry = { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
export type AreaFeature = { type: "Feature"; properties: { level: AreaLevel; slug: string; division?: string }; geometry: Geometry };

export const AREA_SHAPES = shapes as unknown as { type: "FeatureCollection"; features: AreaFeature[] };

const polygons = (g: Geometry): Ring[][] => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

function inRing([x, y]: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Inside the shape (holes respected). */
export function inShape(lng: number, lat: number, g: Geometry): boolean {
  return polygons(g).some(([outer, ...holes]) => inRing([lng, lat], outer) && !holes.some((h) => inRing([lng, lat], h)));
}

const districtShapes = AREA_SHAPES.features.filter((f) => f.properties.level === "district");
const bboxOf = new Map(DISTRICTS.map((d) => [d.slug, d.bbox]));
const shapeOf = new Map(AREA_SHAPES.features.map((f) => [`${f.properties.level}:${f.properties.slug}`, f]));

/** A division's or district's shape. */
export const areaShape = (level: AreaLevel, slug: string) => shapeOf.get(`${level}:${slug}`);

/**
 * The district a point is in. A point just outside every shape (the coast and borders are
 * simplified to a few hundred metres, small islands dropped) goes to the district whose border is
 * nearest, within ~5 km.
 */
export function districtAt(lat: number, lng: number): string | undefined {
  for (const f of districtShapes) {
    const [w, s, e, n] = bboxOf.get(f.properties.slug)!;
    if (lng < w || lng > e || lat < s || lat > n) continue;
    if (inShape(lng, lat, f.geometry)) return f.properties.slug;
  }
  let best: { slug: string; d: number } | undefined;
  for (const f of districtShapes) {
    for (const poly of polygons(f.geometry))
      for (const [x, y] of poly[0]) {
        const d = Math.hypot(x - lng, y - lat);
        if (!best || d < best.d) best = { slug: f.properties.slug, d };
      }
  }
  return best && best.d < 0.05 ? best.slug : undefined;
}

/** A place's stories.district / stories.division: slugs, or '' outside Bangladesh (checked, so not looked at again). */
export function areaColumns(lat: number, lng: number): { district: string; division: string } {
  const district = districtAt(lat, lng);
  return { district: district ?? "", division: getDistrict(district)?.division ?? "" };
}
