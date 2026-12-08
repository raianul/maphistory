/**
 * The public map's Bangladesh-only frame (browser-only, MapLibre): a dotted ground outside the
 * border, a faint named Bay of Bengal, a hairline border, place names inside Bangladesh only, and a
 * zoom that can't go past the whole country. Shared by /map (PlaceMap) and /1971 (Map1971).
 */
import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import { bangladeshShape, BD_BOUNDS, outsideMask } from "./region";
import { THEME } from "./theme";

type GeoData = Parameters<GeoJSONSource["setData"]>[0];

/**
 * A rough Bay of Bengal south of the coast (kept just off it), and where its name goes. Drawn
 * faintly over the blank outside, so the coast reads as a coast.
 */
const SEA: GeoData = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [85.5, 21.3],
            [88.2, 21.45],
            [89.1, 21.55],
            [89.9, 21.6],
            [90.6, 21.75],
            [91.3, 21.75],
            [91.7, 21.25],
            [91.95, 20.85],
            [92.15, 20.45],
            [92.55, 20.05],
            [93.2, 19.2],
            [93.2, 16.5],
            [85.5, 16.5],
            [85.5, 21.3],
          ],
        ],
      },
    },
    { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [90.95, 21.3] } },
  ],
};

/** A small dot on the map's ground colour, repeated outside Bangladesh. */
function dotPattern(): { image: ImageData; pixelRatio: number } {
  const r = 2;
  const size = 14 * r;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = THEME.mapGround;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "rgba(107,91,149,0.16)";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 1.1 * r, 0, Math.PI * 2);
  ctx.fill();
  return { image: ctx.getImageData(0, 0, size, size), pixelRatio: r };
}

/**
 * Bangladesh fills the map at the lowest zoom, and the map can't be moved off it: the smallest zoom
 * is the one that fits the country, and the bounds are what that view shows (a little extra).
 */
export function lockToBangladesh(map: MLMap) {
  const cam = map.cameraForBounds(BD_BOUNDS, { padding: 16 });
  if (!cam || cam.zoom === undefined) return;
  const { clientWidth: w, clientHeight: h } = map.getContainer();
  // Degrees per pixel at that zoom (latitude: Mercator, near the country's middle).
  const lngPerPx = 360 / (512 * 2 ** cam.zoom);
  const latPerPx = lngPerPx * Math.cos((23.7 * Math.PI) / 180);
  const [[west, south], [east, north]] = BD_BOUNDS;
  const cx = (west + east) / 2;
  const cy = (south + north) / 2;
  const halfW = Math.max((east - west) / 2, (w / 2) * lngPerPx) * 1.08;
  const halfH = Math.max((north - south) / 2, (h / 2) * latPerPx) * 1.08;
  map.setMaxBounds(null);
  map.setMinZoom(Math.max(cam.zoom - 0.02, 0));
  map.setMaxBounds([
    [cx - halfW, cy - halfH],
    [cx + halfW, cy + halfH],
  ]);
}

/** Covers everything outside Bangladesh (under the base map's labels) and keeps point labels to Bangladesh. Call on "load". */
export function addBangladeshFrame(map: MLMap) {
  const style = map.getStyle();
  const firstLabel = style.layers.find((l) => l.type === "symbol")?.id;
  map.addSource("outside", { type: "geojson", data: outsideMask() });
  // A light dotted ground outside the border, so Bangladesh stands out without a hard frame.
  const dots = dotPattern();
  if (!map.hasImage("dots")) map.addImage("dots", dots.image, { pixelRatio: dots.pixelRatio });
  map.addLayer({ id: "outside", type: "fill", source: "outside", paint: { "fill-pattern": "dots", "fill-antialias": false } }, firstLabel);
  // A faint sea to the south, named.
  map.addSource("sea", { type: "geojson", data: SEA });
  map.addLayer({ id: "sea", type: "fill", source: "sea", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#dde7f1", "fill-opacity": 0.75 } }, firstLabel);
  map.addLayer({
    id: "sea-label",
    type: "symbol",
    source: "sea",
    filter: ["==", ["geometry-type"], "Point"],
    layout: { "text-field": "বঙ্গোপসাগর", "text-font": ["Noto Sans Italic"], "text-size": 15, "text-letter-spacing": 0 },
    paint: { "text-color": "#7f97b2", "text-halo-color": "#eef3f8", "text-halo-width": 1 },
  });
  map.addLayer(
    {
      id: "outside-border",
      type: "line",
      source: "outside",
      paint: { "line-color": THEME.borderLine, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.8, 12, 1.5] },
    },
    firstLabel,
  );
  // Point labels (towns, areas, places): only those inside Bangladesh. Road and river names
  // are lines; outside ones would be hidden as well, but a line crossing the border would
  // vanish too, so those stay (their roads are under the cover anyway).
  const inside = ["within", bangladeshShape()];
  // The country's own name ("Bangladesh") in the middle of it: left out, the map is all Bangladesh.
  for (const l of style.layers) if (/^(label_country|place_country)/.test(l.id)) map.setLayoutProperty(l.id, "visibility", "none");
  for (const l of style.layers) {
    if (l.type !== "symbol" || /highway|transportation|water_name|waterway|shield/.test(l.id)) continue;
    const current = map.getFilter(l.id);
    map.setFilter(l.id, (current ? ["all", current, inside] : inside) as Parameters<MLMap["setFilter"]>[1]);
  }
}
