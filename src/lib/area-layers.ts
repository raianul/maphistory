/**
 * Divisions and districts on the public map. Browser-only (MapLibre).
 *
 *   whole country   the 8 divisions, lightly shaded by how many places each has, with names and counts
 *   a division      everything outside it dimmed; its districts shaded, named and counted
 *   a district      everything outside it dimmed; its border drawn; its pins shown (PlaceMap)
 *
 * Tapping a shape is handled by PlaceMap (areaAt): even a dimmed neighbour can be tapped to go there.
 */
import type { ExpressionSpecification, FilterSpecification, GeoJSONSource, Map as MLMap } from "maplibre-gl";
import { AREA_CREDIT, DISTRICTS, DIVISIONS, type AreaLevel } from "./bd-areas";
import type { AreaFeature } from "./bd-area-shapes";
import type { MapLang } from "./map-style";

/** What is chosen: nothing (the whole country), a division, or a district (and so its division). */
export type AreaSelection = { division: string | null; district: string | null };
export type AreaCountsData = { divisions: Record<string, number>; districts: Record<string, number> };

export const NO_AREA: AreaSelection = { division: null, district: null };

/** The layer tapped to pick an area (invisible, every shape of the level that can be picked). */
export const AREA_HIT_LAYER = "area-hit";
/** Our area layers, so the map's language switch leaves them alone (they switch on their own). */
export const AREA_LAYER_RE = /^area-/;

/** Above this zoom the whole-country shading fades: the plain map, for browsing by hand. */
const COUNTRY_FADE: [number, number] = [8.5, 9.5];

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

type Colors = { accent: string; ink: string; white: string; ground: string; line: string };

/** A world-sized polygon with the area cut out of it: everything else, to dim. */
function maskAround(f: AreaFeature | undefined) {
  const world: [number, number][] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const holes = !f ? [] : f.geometry.type === "Polygon" ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0]);
  return {
    type: "FeatureCollection" as const,
    features: f ? [{ type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [world, ...holes] } }] : [],
  };
}

/** Adds the area sources and layers: shading and the tap layer under the base map's names, the dimming, borders and names over them. */
export function addAreaLayers(map: MLMap, shapes: AreaFeature[], c: Colors) {
  const firstLabel = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  map.addSource("area-shapes", {
    type: "geojson",
    data: { type: "FeatureCollection", features: shapes.map((f) => ({ ...f, properties: { ...f.properties, key: `${f.properties.level}:${f.properties.slug}`, n: 0 } })) },
    promoteId: "key",
    // CC BY 3.0 IGO: credited in the map's attribution line.
    attribution: AREA_CREDIT,
  });
  map.addSource("area-mask", { type: "geojson", data: maskAround(undefined) });
  map.addSource("area-labels", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

  // Shading: a little accent for every area, more the more places it has; brighter under the pointer.
  map.addLayer(
    {
      id: "area-fill",
      type: "fill",
      source: "area-shapes",
      paint: {
        "fill-color": c.accent,
        "fill-opacity": [
          "case",
          ["boolean", ["feature-state", "hover"], false],
          0.32,
          ["interpolate", ["linear"], ["get", "n"], 0, 0.03, 1, 0.1, 10, 0.18, 50, 0.26],
        ] as ExpressionSpecification,
        "fill-antialias": false,
      },
    },
    firstLabel,
  );
  // Invisible, but tappable: picking a shape works the same with or without shading.
  map.addLayer({ id: AREA_HIT_LAYER, type: "fill", source: "area-shapes", paint: { "fill-color": c.ink, "fill-opacity": 0 } }, firstLabel);
  // Everything outside the chosen area steps back (over the base map's names: they step back too).
  map.addLayer({ id: "area-mask", type: "fill", source: "area-mask", paint: { "fill-color": c.ground, "fill-opacity": 0.78, "fill-antialias": false } });
  map.addLayer({
    id: "area-lines",
    type: "line",
    source: "area-shapes",
    layout: { "line-join": "round" },
    paint: {
      "line-color": ["case", ["==", ["get", "level"], "division"], c.accent, c.line] as ExpressionSpecification,
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, ["case", ["==", ["get", "level"], "division"], 1.2, 0.6], 11, ["case", ["==", ["get", "level"], "division"], 2.5, 1.5]] as ExpressionSpecification,
      "line-opacity": 0.8,
    },
  });
  // The chosen area's own border, bold.
  map.addLayer({
    id: "area-outline",
    type: "line",
    source: "area-shapes",
    filter: ["==", ["get", "key"], ""],
    layout: { "line-join": "round" },
    paint: { "line-color": c.accent, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 2, 11, 3.5] as ExpressionSpecification },
  });
  map.addLayer({
    id: "area-names",
    type: "symbol",
    source: "area-labels",
    layout: {
      "text-field": ["get", "text"],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["case", ["==", ["get", "level"], "division"], 15, 13] as ExpressionSpecification,
      "text-max-width": 7,
      "text-line-height": 1.15,
      "text-padding": 2,
    },
    paint: { "text-color": c.ink, "text-halo-color": c.white, "text-halo-width": 1.6 },
  });
}

/** The shapes' place counts (for the shading) and the names with counts, in the map's language. */
function labels(sel: AreaSelection, counts: AreaCountsData, lang: MapLang) {
  // The whole country: the divisions' names alone (no counts), a quiet map to start from.
  const text = (name: string, n: number) => (n && sel.division ? `${name}\n${lang === "en" ? `${n} places` : `${bn(n)}টি জায়গা`}` : name);
  const shown: { level: AreaLevel; slug: string; name: string; at: [number, number]; n: number }[] = sel.division
    ? DISTRICTS.filter((d) => d.division === sel.division && d.slug !== sel.district).map((d) => ({
        level: "district" as const,
        slug: d.slug,
        name: lang === "en" ? d.name_en : d.name_bn,
        at: d.label,
        n: counts.districts[d.slug] ?? 0,
      }))
    : DIVISIONS.map((d) => ({ level: "division" as const, slug: d.slug, name: lang === "en" ? d.name_en : d.name_bn, at: d.label, n: counts.divisions[d.slug] ?? 0 }));
  return {
    type: "FeatureCollection" as const,
    features: shown.map((a) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: a.at },
      properties: { level: a.level, slug: a.slug, text: text(a.name, a.n) },
    })),
  };
}

/** Draws the map for a selection: what is shaded, named, outlined, dimmed, and what can be tapped. */
export function showAreas(map: MLMap, shapes: AreaFeature[], sel: AreaSelection, counts: AreaCountsData, lang: MapLang) {
  const setFilter = (id: string, f: FilterSpecification) => map.getLayer(id) && map.setFilter(id, f);
  const level = (l: AreaLevel) => ["==", ["get", "level"], l] as FilterSpecification;
  const inDivision = (d: string) => ["all", level("district"), ["==", ["get", "division"], d]] as FilterSpecification;

  (map.getSource("area-shapes") as GeoJSONSource | undefined)?.setData({
    type: "FeatureCollection",
    features: shapes.map((f) => {
      const p = f.properties;
      const n = (p.level === "division" ? counts.divisions : counts.districts)[p.slug] ?? 0;
      return { ...f, properties: { ...p, key: `${p.level}:${p.slug}`, n } };
    }),
  });
  (map.getSource("area-labels") as GeoJSONSource | undefined)?.setData(labels(sel, counts, lang));
  const chosen = sel.district ? `district:${sel.district}` : sel.division ? `division:${sel.division}` : "";
  (map.getSource("area-mask") as GeoJSONSource | undefined)?.setData(maskAround(shapes.find((f) => `${f.properties.level}:${f.properties.slug}` === chosen)));

  const fade = (from: number) => ["interpolate", ["linear"], ["zoom"], COUNTRY_FADE[0], from, COUNTRY_FADE[1], 0] as ExpressionSpecification;
  if (!sel.division) {
    // The whole country: the divisions, shaded and named; they fade as the map is zoomed in by hand.
    setFilter("area-fill", level("division"));
    setFilter("area-hit", level("division"));
    setFilter("area-lines", level("division"));
    map.setPaintProperty("area-names", "text-opacity", fade(1));
    map.setPaintProperty("area-lines", "line-opacity", fade(0.8));
    // Zoomed in by hand past that, a tap is for the map (pins), not for picking a whole division.
    map.setLayerZoomRange("area-fill", 0, COUNTRY_FADE[1]);
    map.setLayerZoomRange(AREA_HIT_LAYER, 0, COUNTRY_FADE[1]);
  } else {
    // A division: its districts shaded (until one is chosen); every district can be tapped, even outside it.
    setFilter("area-fill", sel.district ? ["==", ["get", "key"], "none"] : inDivision(sel.division));
    setFilter("area-hit", level("district"));
    setFilter("area-lines", ["any", level("division"), inDivision(sel.division)] as FilterSpecification);
    map.setPaintProperty("area-names", "text-opacity", 1);
    map.setPaintProperty("area-lines", "line-opacity", 0.8);
    map.setLayerZoomRange("area-fill", 0, 24);
    map.setLayerZoomRange(AREA_HIT_LAYER, 0, 24);
  }
  setFilter("area-outline", ["==", ["get", "key"], chosen]);
}

/** The area under a point on screen that a tap would pick (district or division), if any. */
export function areaAt(map: MLMap, point: { x: number; y: number }): { level: AreaLevel; slug: string; division?: string } | null {
  if (!map.getLayer(AREA_HIT_LAYER)) return null;
  const f = map.queryRenderedFeatures([point.x, point.y], { layers: [AREA_HIT_LAYER] })[0];
  if (!f) return null;
  const p = f.properties as { level: AreaLevel; slug: string; division?: string };
  return { level: p.level, slug: p.slug, division: p.division };
}
