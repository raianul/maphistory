/**
 * The home page (/): its sections, the admin's choices for them (Admin → হোম পেজ), and the
 * drawn Bangladesh map in the desktop hero. Pure and client-safe: the data is loaded in
 * home-data.ts (server).
 */

import { DEFAULT_SPECIAL_DAYS, normalizeDays, type SpecialDay } from "./special-days";

/** The home page's sections that the admin can turn off and reorder (the hero and footer always show). */
export const HOME_SECTIONS = {
  today: "আজকের দিনে",
  collections: "বাছাই করা সংগ্রহ",
  trips: "ঘুরে দেখুন",
  events: "ইতিহাসের ঘটনা",
  video: "নতুন ভিডিও",
  follow: "ফলো করুন",
} as const;

export type HomeSectionId = keyof typeof HOME_SECTIONS;
export const HOME_SECTION_IDS = Object.keys(HOME_SECTIONS) as HomeSectionId[];
export const isHomeSection = (v: unknown): v is HomeSectionId => typeof v === "string" && v in HOME_SECTIONS;

/** How many featured collections, districts and hero pins at most. */
export const HOME_LIMITS = { collections: 8, districts: 6, heroPins: 10 } as const;

/** Which home page shows at /: the বুলি launch page, or the map home page (kept as the backup). */
export const HOME_MODES = { buli: "বুলি (আমার জেলার বুলি)", map: "মানচিত্র (আগের হোম পেজ)" } as const;
export type HomeMode = keyof typeof HOME_MODES;

/**
 * What the admin chose. `collections` and `districts` are slugs in order; null = the default
 * (published collections in their own order; the most opened districts that have a visit plan).
 */
export type HomeSettings = {
  mode: HomeMode;
  sections: { id: HomeSectionId; on: boolean }[];
  collections: string[] | null;
  districts: string[] | null;
  /** Special days: on its date, a day's hero replaces the default one (src/lib/special-days.ts). */
  days: SpecialDay[];
};

export const DEFAULT_HOME: HomeSettings = {
  mode: "buli",
  sections: HOME_SECTION_IDS.map((id) => ({ id, on: true })),
  collections: null,
  districts: null,
  days: DEFAULT_SPECIAL_DAYS,
};

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const slugList = (v: unknown, max: number): string[] | null =>
  Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === "string" && SLUG.test(s)))].slice(0, max) : null;

/**
 * Any stored value (old, partial or broken) as complete settings: every section once, in the
 * stored order, sections it doesn't know about added at the end (on), unknown ones dropped.
 */
export function normalizeHome(raw: unknown): HomeSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<HomeSectionId>();
  const sections: HomeSettings["sections"] = [];
  for (const s of Array.isArray(r.sections) ? r.sections : []) {
    const id = (s as { id?: unknown })?.id;
    if (!isHomeSection(id) || seen.has(id)) continue;
    seen.add(id);
    sections.push({ id, on: (s as { on?: unknown }).on !== false });
  }
  for (const id of HOME_SECTION_IDS) if (!seen.has(id)) sections.push({ id, on: true });
  return {
    mode: r.mode === "map" ? "map" : "buli",
    sections,
    collections: slugList(r.collections, HOME_LIMITS.collections),
    districts: slugList(r.districts, HOME_LIMITS.districts),
    days: normalizeDays(r.days),
  };
}

/** The sections to show, in order. */
export const shownSections = (s: HomeSettings): HomeSectionId[] => s.sections.filter((x) => x.on).map((x) => x.id);

/**
 * Items in the admin's order (by slug), or all of them in their own order when nothing was chosen.
 * Chosen slugs that no longer exist (unpublished, deleted) are skipped.
 */
export function pickInOrder<T extends { slug: string }>(all: T[], chosen: string[] | null, max: number): T[] {
  if (!chosen) return all.slice(0, max);
  const bySlug = new Map(all.map((x) => [x.slug, x]));
  return chosen.flatMap((s) => (bySlug.has(s) ? [bySlug.get(s)!] : [])).slice(0, max);
}

/** Districts by how often their places were opened, most first (ties: by name). */
export function rankDistricts(rows: { district: string | null; views: number }[], only?: Set<string>): string[] {
  const n = new Map<string, number>();
  for (const r of rows) if (r.district && (!only || only.has(r.district))) n.set(r.district, (n.get(r.district) ?? 0) + (r.views || 0));
  if (only) for (const d of only) if (!n.has(d)) n.set(d, 0);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d]) => d);
}

/**
 * The next days of the year (MM-DD) after `today` that have events, wrapping into next year,
 * at most `max`. `days` is sorted.
 */
export function nextEventDays(days: string[], today: string, max: number): string[] {
  const after = days.filter((d) => d > today);
  const before = days.filter((d) => d < today);
  return [...after, ...before].slice(0, max);
}

// ── The drawn map (desktop hero) ─────────────────────────────────────────────────────────

type Pt = [number, number];
type Geometry = { type: "Polygon"; coordinates: Pt[][] } | { type: "MultiPolygon"; coordinates: Pt[][][] };

/**
 * Douglas–Peucker: drops points closer than `tol` to the line between their neighbours. A closed
 * ring (first point = last) is split at its farthest point, so it never collapses to a line.
 */
export function simplify(ring: Pt[], tol: number): Pt[] {
  if (ring.length <= 4) return ring;
  const [x0, y0] = ring[0];
  const [xn, yn] = ring[ring.length - 1];
  if (x0 === xn && y0 === yn) {
    let far = 1;
    for (let i = 1; i < ring.length - 1; i++) if (Math.hypot(ring[i][0] - x0, ring[i][1] - y0) > Math.hypot(ring[far][0] - x0, ring[far][1] - y0)) far = i;
    return [...simplifyLine(ring.slice(0, far + 1), tol).slice(0, -1), ...simplifyLine(ring.slice(far), tol)];
  }
  return simplifyLine(ring, tol);
}

function simplifyLine(ring: Pt[], tol: number): Pt[] {
  if (ring.length <= 2) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack: [number, number][] = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [x1, y1] = ring[a];
    const [x2, y2] = ring[b];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    let far = -1;
    let best = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * ring[i][0] - dx * ring[i][1] + x2 * y1 - y2 * x1) / len;
      if (d > best) {
        best = d;
        far = i;
      }
    }
    if (far > 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}

/** A frame that maps longitude/latitude into an SVG box (plain equirectangular, latitude-corrected). */
export type Frame = { w: number; h: number; west: number; north: number; k: number; cos: number };

export function frameFor(bbox: [number, number, number, number], w: number, pad = 0): Frame {
  const [west, south, east, north] = bbox;
  const cos = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const k = (w - 2 * pad) / ((east - west) * cos);
  const h = Math.round((north - south) * k + 2 * pad);
  return { w, h, west: west - pad / (k * cos), north: north + pad / k, k, cos };
}

export const project = (f: Frame, lng: number, lat: number): Pt => [
  Math.round((lng - f.west) * f.cos * f.k * 10) / 10,
  Math.round((f.north - lat) * f.k * 10) / 10,
];

/**
 * One shape as an SVG path, simplified for a small drawing: tiny islands dropped, each ring
 * thinned to `tol` degrees.
 */
export function shapePath(g: Geometry, f: Frame, tol = 0.02): string {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const parts: string[] = [];
  for (const poly of polys) {
    const outer = poly[0];
    if (!outer || outer.length < 4) continue;
    const xs = outer.map((p) => p[0]);
    const ys = outer.map((p) => p[1]);
    // Islets smaller than the tolerance would be a dot: left out.
    if (Math.max(...xs) - Math.min(...xs) < tol * 2 && Math.max(...ys) - Math.min(...ys) < tol * 2) continue;
    const pts = simplify(outer, tol).map(([lng, lat]) => project(f, lng, lat));
    if (pts.length < 3) continue;
    parts.push(`M${pts.map((p) => p.join(",")).join("L")}Z`);
  }
  return parts.join("");
}
