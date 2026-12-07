/**
 * The drawn Bangladesh map for বুলি (home page and /buli): the 64 districts and 8 divisions as SVG
 * paths, from the site's own borders (bd-area-shapes), simplified for a phone. Computed once per
 * server; the shapes file never reaches the browser, only these paths (~35 KB, ~12 KB compressed).
 */
import { AREA_SHAPES } from "../bd-area-shapes";
import { DISTRICTS } from "../bd-areas";
import { frameFor, project, shapePath } from "../home-page";
import { BD_BOUNDS } from "../region";

export type BuliGeo = {
  w: number;
  h: number;
  districts: { slug: string; d: string; label: [number, number] }[];
  divisions: { slug: string; d: string }[];
};

const W = 300;
const [[WEST, SOUTH], [EAST, NORTH]] = BD_BOUNDS;
const FRAME = frameFor([WEST, SOUTH, EAST, NORTH], W, 4);
/** Whole pixels are enough at this size: about half the bytes. */
const ints = (d: string) => d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n))));
const labelOf = new Map(DISTRICTS.map((d) => [d.slug, project(FRAME, d.label[0], d.label[1])]));

export const BULI_GEO: BuliGeo = {
  w: FRAME.w,
  h: FRAME.h,
  districts: AREA_SHAPES.features
    .filter((f) => f.properties.level === "district" && labelOf.has(f.properties.slug))
    .map((f) => ({ slug: f.properties.slug, d: ints(shapePath(f.geometry, FRAME, 0.012)), label: labelOf.get(f.properties.slug)! })),
  divisions: AREA_SHAPES.features.filter((f) => f.properties.level === "division").map((f) => ({ slug: f.properties.slug, d: ints(shapePath(f.geometry, FRAME, 0.012)) })),
};
