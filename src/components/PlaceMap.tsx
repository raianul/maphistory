"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MLMap, MapLayerMouseEvent, Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { pinTarget, type MapPin } from "@/lib/map-pin";
import { BANGLADESH_ONLY, bangladeshShape, BD_BOUNDS, BD_MIN_ZOOM, inRegion, MAX_BOUNDS, outsideMask } from "@/lib/region";
import { areaFromPath, areaPath, boundsOf, getDistrict, getDivision, tripFromPath, tripPath, type AreaLevel } from "@/lib/bd-areas";
import type { AreaFeature } from "@/lib/bd-area-shapes";
import { addAreaLayers, AREA_HIT_LAYER, AREA_LAYER_RE, areaAt, NO_AREA, showAreas, type AreaCountsData, type AreaSelection } from "@/lib/area-layers";
import { AreaPanel, AreaTrail } from "./Areas";
import { PIN_MIN_ZOOM, tileKey, tilesInView, type Tile } from "@/lib/tiles";
import { HEAD_Y, pillImage, pinImage } from "@/lib/map-markers";
import type { PublicEventCard } from "@/lib/events/public";
import { bnDistance, haversine } from "@/lib/format";
import { initialMapLang, loadStyle, MIN_ZOOM, saveMapLang, setMapLang, type MapLang } from "@/lib/map-style";
import { searchPlaces, type GeoResult } from "@/lib/geo-search";
import { AiPanel, aiShareUrl, type AiTarget } from "./AiPanel";
import type { AiPlace } from "@/lib/ai/types";
import { OnThisDayPanel, STEP_REQUEST } from "./OnThisDayPanel";
import { OPEN_EVENT, OPEN_PLACE, type PlaceSource } from "./PlaceLink";
import { slugOf, track, withCampaign } from "@/lib/analytics";
import { MAP_PATH } from "@/lib/links";
import { isPlaceSlug } from "@/lib/slug";
import { StepPopup } from "./StepPopup";
import { SHEET_EVENT, SHEET_REQUEST } from "./SidePanel";
import { SearchBox, type SiteHit } from "./SearchBox";
import Link from "next/link";
import { BrandMark, CategoryChips, PinPreview, TabBar, ZoomButtons, type MapSection, type PinFilter, type PinPreviewData } from "./MapShell";
import { ExplorePanel, FirstVisitHint, HINT_KEY, MapRail, TodayPill, TripsList, useExplore, type RailItem } from "./MapRail";
import { CollectionBar, CollectionsPanel } from "./Collections";
import { TimeControls, TimePanel } from "./TimeMap";
import { TripPanel, type TripState } from "./TripPlan";
import { buildPlan, isBudget, type Budget, type TripData, type TripPlace } from "@/lib/trip-plan";
import { eraOf, getTimeEra, isTimeEra, itemsIn, nextStop, timeLabel, TIME_ERAS, type TimeItem, type TimeSel, type TimeShow } from "@/lib/time-eras";
import { BirthdayPopup } from "./Birthday";
import type { PublicCollection } from "@/lib/collections";
import type { CategoryId } from "@/lib/categories";
import { THEME } from "@/lib/theme";
import { addEventLayers, allBounds, drawSteps, EVENT_CLICK_LAYERS, EVENT_LAYERS, stepBounds } from "@/lib/events/draw";
import type { PublicEvent } from "@/lib/events/public";
import type { TimelineStep } from "@/lib/events/schema";

const OLD_DHAKA: [number, number] = [90.399, 23.716];
const NO_COUNTS: AreaCountsData = { divisions: {}, districts: {} };
/** A visit plan not loaded yet (one object, so it doesn't count as a change on every render). */
const TRIP_LOADING: TripState = { status: "loading" };
/** The time a visit plan opens with: a whole day. */
const DEFAULT_BUDGET: Budget = "day";
/** Pins on the map, each place once (a district's own list and the squares overlap). */
const pinKey = (p: MapPin) => `${p.name}@${p.lat},${p.lng}`;

type GeoData = Parameters<GeoJSONSource["setData"]>[0];

/** The amber of featured and selected pins (the home page's accent on the map). */
const FEATURED = "#FFC65C";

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
function lockToBangladesh(map: MLMap) {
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

/** An opacity that fades in over one zoom level from `from`: pins and their names appear as the map comes close. */
const fadeIn = (from: number) => ["interpolate", ["linear"], ["zoom"], from, 0, from + 1, 1] as unknown as number;

function toGeoJSON(pins: MapPin[]): GeoData {
  return {
    type: "FeatureCollection",
    // Each feature carries what opening it needs (MapLibre keeps properties as plain values).
    features: pins.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: {
        label: p.label,
        label_en: p.label_en ?? p.label,
        verified: p.verified,
        name: p.name,
        kind: p.kind ?? "",
        slug: p.slug ?? "",
        // For the chips and the hover preview.
        // ",park,liberation," so a chip's filter can look for ",park," (properties are plain values).
        categories: p.categories?.length ? `,${p.categories.join(",")},` : "",
        video: !!p.video,
        thumb: p.thumb ?? "",
        line: p.line ?? "",
        likes: p.likes ?? 0,
      },
    })),
  };
}

/** One square's pins from the server (cached there and by the browser). */
async function fetchTile(t: Tile, signal: AbortSignal): Promise<MapPin[]> {
  const res = await fetch(`/api/pins/${tileKey(t)}`, { signal });
  if (!res.ok) throw new Error(`pins ${tileKey(t)}: HTTP ${res.status}`);
  return ((await res.json()) as { pins: MapPin[] }).pins;
}

/**
 * The public map. Pins are saved stories the admin switched on ("ম্যাপে পিন"), loaded square by
 * square (see lib/tiles.ts): only the squares on screen, only from city zoom in, each once. Any
 * other named place on the base map can still be clicked for its story.
 */
/** The room the place panel takes on wide screens: its width plus the gap around it (a floating card). */
function panelSpace() {
  // The panel is a column of its own beside the map (desktop), never over it: nothing to leave room for.
  return 0;
}

/**
 * @param curated slugs of the hand-written places (content/): their /place/<slug> is a route of its own.
 * @param initialAi a place page (/place/<slug>) rendered on the server: its story, open at once.
 * @param initialArea a division's or district's page (/division/<slug>, /district/<slug>): chosen at once, its panel open (with its saved story, when there is one).
 */
export function PlaceMap({
  curated = [],
  initialAi,
  initialArea,
  initialTrip,
}: {
  curated?: string[];
  initialAi?: { target: AiTarget; place: AiPlace };
  initialArea?: { level: AreaLevel; slug: string; story?: AiPlace; pins?: MapPin[] };
  /** A district's visit plan open (/district/<slug>/trip), with its saved places when there are any. */
  initialTrip?: { district: string; budget?: Budget; places?: TripPlace[] };
} = {}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const userMarker = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);
  /** The map is turned or tilted (shouldn't happen any more): show the "straighten" button. */
  const [turned, setTurned] = useState(false);
  /** The language of the base map's place names (the content itself stays Bangla). */
  const [mapLang, setMapLangState] = useState<MapLang>("bn");
  const mapLangRef = useRef<MapLang>("bn");
  /** The map once loaded, for components drawn over it (refs can't be read while rendering). */
  const [mapObj, setMapObj] = useState<MLMap | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  // EXPERIMENT: a base-map place clicked for a live AI story.
  const [aiTarget, setAiTarget] = useState<AiTarget | null>(initialAi?.target ?? null);
  /** A story already loaded (the page's own, or fetched for Back/Forward): shown without a request. */
  const [preload, setPreload] = useState<{ key: string; place: AiPlace } | null>(
    initialAi ? { key: `${initialAi.target.name}@${initialAi.target.lat},${initialAi.target.lng}`, place: initialAi.place } : null,
  );
  /** "On this day": closed, its list, or one event (by slug). One panel at a time with stories. */
  const [otd, setOtd] = useState<{ slug: string | null } | null>(null);
  /** Where the open event happened, for the ring on the map. */
  const [otdPlace, setOtdPlace] = useState<{ lat: number; lng: number } | null>(null);
  /** The open event's timeline, as shown: the event and the current step (−1 = story only, no timeline). */
  const [timeline, setTimeline] = useState<{ event: PublicEvent; step: number } | null>(null);
  // First-visit tip: shown until the visitor opens their first story.
  const [showTip, setShowTip] = useState(false);
  useEffect(() => {
    let seen = true;
    try {
      seen = !!localStorage.getItem(HINT_KEY);
    } catch {
      // storage blocked: no hint (it would come back on every visit)
    }
    const p = new URLSearchParams(window.location.search);
    const plain = window.location.pathname === MAP_PATH && ![...p.keys()].some((k) => !/^utm_/.test(k));
    if (!seen && plain) queueMicrotask(() => setShowTip(true));
  }, []);
  /** অন্বেষণ, the featured pins, the district list: /api/explore. */
  const explore = useExplore();
  const exploreRef = useRef(explore);
  useEffect(() => {
    exploreRef.current = explore;
  });
  /** ঘুরে দেখুন's district list is open. */
  const [tripsList, setTripsList] = useState(false);
  const tipMarker = useRef<Marker | null>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  /** The chip chosen above the map (one category, or "has a video"); null = every pin. */
  const [pinFilter, setPinFilter] = useState<PinFilter | null>(null);
  /** Zoomed in far enough for pins (and so for their chips). */
  const [pinsShown, setPinsShown] = useState(false);
  /** The collection shown on the map (only its places, numbered), and which of them is open. */
  const [coll, setColl] = useState<PublicCollection | null>(null);
  const [collAt, setCollAt] = useState<number | null>(null);
  /** The সংগ্রহ panel is open (the list, or the open collection). */
  const [collPanel, setCollPanel] = useState(false);
  const [collLoading, setCollLoading] = useState(false);
  /** The listed day's events (আজকের দিনে), shown as year pins on the map while the list is open. */
  const [dayEvents, setDayEvents] = useState<PublicEventCard[]>([]);
  // ── The time map (সময়) ─────────────────────────────────────────────────────────────────
  /** The chosen era or decade: while set, the map shows only what belongs to it. */
  const [time, setTime] = useState<TimeSel | null>(null);
  const [timeShow, setTimeShow] = useState<TimeShow>("both");
  /** Its panel (the list; phones: the controls too) is open. */
  const [timeOpen, setTimeOpen] = useState(false);
  /** Every place and event with its year, loaded the first time the time map opens. */
  const [timeItems, setTimeItems] = useState<TimeItem[] | null>(null);
  /** ▶: the time map moves on by itself, decade by decade (১৯৭১ month by month). */
  const [timePlaying, setTimePlaying] = useState(false);
  // ── "ঘুরে দেখুন": a district's visit plan ─────────────────────────────────────────────────
  /** The district whose plan is on the map, and the time the visitor has. */
  const [trip, setTrip] = useState<{ district: string; budget: Budget } | null>(() => (initialTrip ? { district: initialTrip.district, budget: initialTrip.budget ?? DEFAULT_BUDGET } : null));
  /** Its panel is open (it steps aside while one of its places is open). */
  const [tripOpen, setTripOpen] = useState(!!initialTrip);
  /** Each district's places with the AI's judgement, once loaded (by slug). */
  const [tripStates, setTripStates] = useState<Record<string, TripState>>(() =>
    initialTrip?.places ? { [initialTrip.district]: { status: "ready", places: initialTrip.places } } : {},
  );
  /** The visitor's position, when the plan starts from it. */
  const [tripStart, setTripStart] = useState<{ lat: number; lng: number } | null>(null);
  const [tripLocating, setTripLocating] = useState(false);
  const [tripNote, setTripNote] = useState<string | null>(null);
  const tripState: TripState | null = trip ? (tripStates[trip.district] ?? TRIP_LOADING) : null;
  const tripPlan = useMemo(
    () => (trip && tripState?.status === "ready" ? buildPlan(tripState.places, trip.budget, tripStart ?? undefined) : null),
    [trip, tripState, tripStart],
  );
  /** Desktop: the pin under the pointer, previewed in a small card. */
  const [preview, setPreview] = useState<PinPreviewData | null>(null);
  /** The floating search, so the map knows where its visible area begins. */
  const overlayRef = useRef<HTMLDivElement>(null);

  // ── Divisions and districts ─────────────────────────────────────────────────────────────
  /** The chosen division or district (from the address: /division/<slug>, /district/<slug>). */
  const [area, setArea] = useState<AreaSelection>(() =>
    initialArea?.level === "district"
      ? { division: getDistrict(initialArea.slug)?.division ?? null, district: initialArea.slug }
      : initialArea?.level === "division"
        ? { division: initialArea.slug, district: null }
        : NO_AREA,
  );
  const areaRef = useRef(area);
  useEffect(() => {
    areaRef.current = area;
  });
  /** The chosen area's panel (its story, and what is inside it) is open. */
  const [areaInfo, setAreaInfo] = useState(!!initialArea && !initialTrip);
  /** The saved story that came with the page, shown at once for that area. */
  const areaPreload = useRef(initialArea?.story ? { key: `${initialArea.level}:${initialArea.slug}`, place: initialArea.story } : null);
  /** How many places each division and district has. */
  const [areaCounts, setAreaCounts] = useState<AreaCountsData>(NO_COUNTS);
  /** The shapes (loaded with the map) and the point-in-district test that comes with them. */
  const shapes = useRef<{ features: AreaFeature[]; districtAt: (lat: number, lng: number) => string | undefined } | null>(null);
  /** Each district's places, once loaded (by slug): coming back to one is free. */
  // A district's page brings its places along (they are in its HTML, as links).
  const [districtPins, setDistrictPins] = useState<Record<string, MapPin[]>>(() =>
    initialArea?.level === "district" && initialArea.pins ? { [initialArea.slug]: initialArea.pins } : {},
  );

  // ── Pins, square by square ──────────────────────────────────────────────────────────────
  /** Squares already loaded (key "z/x/y" → its pins), or in flight. Kept for the visit: panning back is free. */
  const tiles = useRef(new Map<string, MapPin[] | "loading">());
  /** Every pin loaded so far: drawn on the map and used by "near me". */
  const [pins, setPins] = useState<MapPin[]>([]);
  const tileAbort = useRef<AbortController | null>(null);

  /** Fetches the squares on screen that aren't loaded yet (only from city zoom in, where pins show). */
  function loadPins() {
    const map = mapRef.current;
    if (!map || map.getZoom() < PIN_MIN_ZOOM) return;
    const b = map.getBounds();
    const wanted = tilesInView({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
    const missing = wanted.filter((t) => !tiles.current.has(tileKey(t)));
    if (!missing.length) return;
    tileAbort.current ??= new AbortController();
    const signal = tileAbort.current.signal;
    for (const t of missing) {
      const key = tileKey(t);
      tiles.current.set(key, "loading");
      fetchTile(t, signal)
        .then((found) => {
          tiles.current.set(key, found);
          if (found.length) setPins([...tiles.current.values()].flatMap((v) => (v === "loading" ? [] : v)));
        })
        // A square that failed (offline, server busy) is tried again on the next move.
        .catch(() => tiles.current.delete(key));
    }
  }
  const loadPinsRef = useRef(loadPins);
  useEffect(() => {
    loadPinsRef.current = loadPins;
  });
  // Leaving the page: stop squares still loading.
  useEffect(() => () => tileAbort.current?.abort(), []);

  /** The chosen district's own places (null while loading). */
  const districtList = area.district ? (districtPins[area.district] ?? null) : null;
  /** Every pin to draw: the squares loaded so far, and the chosen district's places. */
  const drawnPins = useMemo(() => {
    if (!districtList?.length) return pins;
    const seen = new Set(pins.map(pinKey));
    return [...pins, ...districtList.filter((p) => !seen.has(pinKey(p)))];
  }, [pins, districtList]);
  // Draw the pins loaded so far.
  useEffect(() => {
    if (ready) (mapRef.current?.getSource("pins") as GeoJSONSource | undefined)?.setData(toGeoJSON(drawnPins));
  }, [ready, drawnPins]);

  /** The chips: the kinds of place among the pins shown (a chosen district's, else those loaded so far), the commonest first. */
  const chipPins = useMemo(() => (area.district ? (districtList ?? []) : pins), [area.district, districtList, pins]);
  const pinKinds = useMemo(() => {
    const n = new Map<CategoryId, number>();
    for (const p of chipPins) for (const c of p.categories ?? []) n.set(c, (n.get(c) ?? 0) + 1);
    return [...n].map(([id, count]) => ({ id, n: count })).sort((a, b) => b.n - a.n);
  }, [chipPins]);
  const pinVideos = chipPins.filter((p) => p.video).length;

  // Draw the divisions and districts for what is chosen, with their counts, in the map's language.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !shapes.current) return;
    showAreas(map, shapes.current.features, area, areaCounts, mapLang);
  }, [ready, area, areaCounts, mapLang]);

  // A chosen district: its places, all at once (whatever the zoom).
  useEffect(() => {
    const slug = area.district;
    if (!slug || districtPins[slug]) return;
    const ctrl = new AbortController();
    const got = (pins: MapPin[]) => setDistrictPins((all) => ({ ...all, [slug]: pins }));
    fetch(`/api/pins/district/${slug}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ pins: MapPin[] }>) : { pins: [] }))
      .then((d) => got(d.pins))
      .catch(() => !ctrl.signal.aborted && got([]));
    return () => ctrl.abort();
  }, [area.district, districtPins]);

  // The open place comes from the URL: /place/<slug> shows its story in the side panel.
  const router = useRouter();
  const pathname = usePathname();
  // A hand-written place's own route (/place/<slug>); an AI story's page address is not one of these.
  const pathSlug = pathname.match(/^\/place\/([^/]+)/)?.[1] ?? null;
  const selected = pathSlug && curated.includes(pathSlug) ? pathSlug : null;

  /** Whether the open story's history entry was pushed here (so closing = Back to the map). */
  const openedHere = useRef(false);
  /** How much of the screen the phone sheet covers right now (px), as told by SidePanel. */
  const sheetPx = useRef(0);
  /** The place the panel is about, so the map can keep it in view when the sheet moves. */
  const focusPoint = useRef<{ lng: number; lat: number } | null>(null);

  /**
   * Moves the map so a point sits in the middle of the map that is still
   * visible: left of the panel on desktop; on phones, between the search bar
   * and the bottom sheet (whatever height it has).
   */
  /** The zoom a focus is still flying to: a re-focus mid-flight (the sheet settling) keeps it. */
  const focusZoom = useRef<number | null>(null);
  function focus(lng: number, lat: number, zoom?: number) {
    const map = mapRef.current;
    if (!map) return;
    if (zoom === undefined && map.isMoving() && focusZoom.current !== null) zoom = focusZoom.current;
    focusZoom.current = zoom ?? null;
    if (zoom !== undefined) map.once("moveend", () => (focusZoom.current = null));
    focusPoint.current = { lng, lat };
    const wide = window.matchMedia("(min-width: 768px)").matches;
    // Half the panel's width (a CSS token), so the point sits in the middle of the visible map.
    const panel = panelSpace();
    // Phones: the sheet opens at half height before it has reported in.
    const sheet = sheetPx.current || Math.round(window.innerHeight * 0.56);
    const top = overlayRef.current?.getBoundingClientRect().bottom ?? 0;
    const mapTop = container.current?.getBoundingClientRect().top ?? 0;
    const mapH = container.current?.clientHeight ?? window.innerHeight;
    // Visible band in map coordinates: from below the search to above the sheet.
    const bandTop = Math.max(0, top - mapTop);
    const bandBottom = Math.max(bandTop + 40, mapH - sheet);
    const dy = Math.round((bandTop + bandBottom) / 2 - mapH / 2);
    map.easeTo({
      center: [lng, lat],
      zoom: zoom ?? map.getZoom(),
      offset: wide ? [-Math.round(panel / 2), 0] : [0, dy],
      duration: zoom ? 1200 : 600,
    });
  }

  /** The side panel's width on wide screens (0 on phones), from its CSS token. */
  function panelWidth() {
    if (typeof window === "undefined" || !window.matchMedia("(min-width: 768px)").matches) return 0;
    return panelSpace();
  }

  /** The map's free area (what the panel and search leave visible), as fitBounds padding. */
  function freePadding() {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const panel = panelSpace();
    const top = Math.max(0, (overlayRef.current?.getBoundingClientRect().bottom ?? 0) - (container.current?.getBoundingClientRect().top ?? 0));
    const sheet = sheetPx.current || Math.round(window.innerHeight * 0.56);
    return wide ? { top: top + 40, bottom: 60, left: 60, right: panel + 60 } : { top: top + 24, bottom: sheet + 24, left: 32, right: 32 };
  }

  /** Frames a timeline step in the free area. Unknown places (no bounds) never move the map. */
  const eventFrame = useRef<[[number, number], [number, number]] | null>(null);
  function frameStep(b: [[number, number], [number, number]] | undefined) {
    const map = mapRef.current;
    if (!map || !b) return;
    eventFrame.current = b;
    focusPoint.current = null;
    map.fitBounds(b, { padding: freePadding(), maxZoom: 15, duration: 900 });
  }

  /** The map's free area with no panel open: below the search (and trail), above the tab bar on phones. */
  function openPadding() {
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const top = Math.max(0, (overlayRef.current?.getBoundingClientRect().bottom ?? 0) - (container.current?.getBoundingClientRect().top ?? 0));
    return { top: top + 16, bottom: wide ? 40 : 96, left: 24, right: wide ? 96 : 24 };
  }
  /** The area framed with its panel open, so moving the phone sheet keeps it in view. */
  const areaFrame = useRef<[[number, number], [number, number]] | null>(null);
  /** Frames a division, a district or the whole country in what the panel (if open) leaves visible. */
  function frameArea(b: [[number, number], [number, number]], withPanel: boolean) {
    const map = mapRef.current;
    if (!map) return;
    areaFrame.current = withPanel ? b : null;
    focusPoint.current = null;
    eventFrame.current = null;
    map.fitBounds(b, { padding: withPanel ? freePadding() : openPadding(), duration: 900 });
  }

  // The sheet moved (peek, half, full): keep the place in the visible part of the map.
  useEffect(() => {
    const onSheet = (e: Event) => {
      const px = (e as CustomEvent<number>).detail;
      const changed = Math.abs(px - sheetPx.current) > 8;
      sheetPx.current = px;
      if (changed && px > 0 && focusPoint.current) focus(focusPoint.current.lng, focusPoint.current.lat);
      else if (changed && px > 0 && eventFrame.current) frameStep(eventFrame.current);
      else if (changed && px > 0 && areaFrame.current && areaInfo) frameArea(areaFrame.current, true);
    };
    window.addEventListener(SHEET_EVENT, onSheet);
    return () => window.removeEventListener(SHEET_EVENT, onSheet);
  });

  function dismissTip() {
    setShowTip(false);
    tipMarker.current?.remove();
    tipMarker.current = null;
    try {
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      // storage blocked: the tip may show again next visit
    }
  }

  // ── Divisions and districts: choosing one ──────────────────────────────────────────────
  /** Set before a Back that only closes a panel: the area the map returns to stays as it is, panel closed. */
  const quietPop = useRef(false);

  /**
   * Goes to a division or district: chosen, framed, its panel open, at its own address
   * (/division/<slug>, /district/<slug>; a new history entry, so Back goes up again).
   */
  function selectArea(level: AreaLevel, slug: string, opts: { push?: boolean; info?: boolean } = {}) {
    const division = level === "division" ? getDivision(slug) : undefined;
    const district = level === "district" ? getDistrict(slug) : undefined;
    const a = division ?? district;
    if (!a) return;
    const { push = true, info = true } = opts;
    const url = areaPath(level, slug);
    // A hand-written place is its own route: the area's page is too.
    if (selected) return router.push(url, { scroll: false });
    // One panel at a time; a collection, an event or a visit plan on the map ends.
    setTripsList(false);
    setAiTarget(null);
    setOtd(null);
    setOtdPlace(null);
    setTimeline(null);
    setCollPanel(false);
    if (coll) closeCollection();
    endTrip();
    dismissTip();
    if (area.district !== (district?.slug ?? null)) setPinFilter(null);
    setArea(district ? { division: district.division, district: district.slug } : { division: slug, district: null });
    setAreaInfo(info);
    if (push && window.location.pathname !== url) window.history.pushState(window.history.state, "", url);
    openedHere.current = false;
    track("area_open", { level, slug });
    frameArea(boundsOf(a), info);
  }

  /** Back to the whole country: the divisions, nothing chosen. */
  function showCountry(push = true) {
    endTrip();
    setArea(NO_AREA);
    setAreaInfo(false);
    setPinFilter(null);
    const home = withCampaign(MAP_PATH);
    if (push && window.location.pathname + window.location.search !== home) window.history.pushState(window.history.state, "", home);
    frameArea(BD_BOUNDS, false);
  }

  /** The trail's last step: the chosen area's panel opens (closing a place's), or closes. */
  function toggleAreaInfo() {
    if (areaInfo) return setAreaInfo(false);
    const level: AreaLevel = area.district ? "district" : "division";
    const slug = area.district ?? area.division;
    if (!slug) return;
    setAiTarget(null);
    setOtd(null);
    setCollPanel(false);
    // A visit plan on the map stays; its panel steps aside for the district's.
    setTripOpen(false);
    const url = areaPath(level, slug);
    if (window.location.pathname !== url) window.history.replaceState(window.history.state, "", withCampaign(url));
    openedHere.current = false;
    setAreaInfo(true);
    const a = level === "district" ? getDistrict(slug) : getDivision(slug);
    if (a) frameArea(boundsOf(a), true);
  }

  /** A tap on the map, not on a pin: picks the division or district under it (see areaAt). */
  function tapArea(hit: { level: AreaLevel; slug: string; division?: string }) {
    const { division, district } = areaRef.current;
    if (hit.level === "division") return selectArea("division", hit.slug);
    if (hit.slug === district) return;
    // Inside the chosen division: that district. A district of another division: that division first.
    if (hit.division && hit.division !== division) return selectArea("division", hit.division);
    selectArea("district", hit.slug);
  }
  const tapAreaRef = useRef(tapArea);
  /** Back/Forward to an area's address: chosen again (its panel opens, unless Back only closed another panel). */
  const areaFromHistory = useRef((ar: { level: AreaLevel; slug: string } | null, quiet: boolean) => {
    void ar;
    void quiet;
  });
  const frameAreaRef = useRef(frameArea);
  useEffect(() => {
    frameAreaRef.current = frameArea;
    tapAreaRef.current = tapArea;
    areaFromHistory.current = (ar, quiet) => {
      if (!ar) {
        if (!areaRef.current.division) return;
        setArea(NO_AREA);
        setAreaInfo(false);
        if (!quiet) frameArea(BD_BOUNDS, false);
        return;
      }
      const district = ar.level === "district" ? getDistrict(ar.slug) : undefined;
      const a = district ?? getDivision(ar.slug);
      if (!a) return;
      setArea(district ? { division: district.division, district: district.slug } : { division: ar.slug, district: null });
      setAreaInfo(!quiet);
      if (!quiet) frameArea(boundsOf(a), true);
    };
  });

  /** EXPERIMENT: opens a live AI story for any named place on the base map. */
  function openAi(target: AiTarget, zoom?: number, source: PlaceSource = "map") {
    track("place_open", { slug: target.slug, place_name: target.name, source });
    setTripsList(false);
    setCollPanel(false);
    setTimeOpen(false);
    setTripOpen(false);
    setAreaInfo(false);
    // A place outside the chosen district (from search, a link in a story): its own district is chosen instead.
    const here = area.district && shapes.current && target.lat ? shapes.current.districtAt(target.lat, target.lng) : area.district;
    if (area.district && here !== area.district) {
      const d = getDistrict(here);
      setArea(d ? { division: d.division, district: d.slug } : NO_AREA);
    }
    // A place with a hand-written page (e.g. Ahsan Manzil): that page, in its own panel.
    if (target.slug && curated.includes(target.slug)) {
      dismissTip();
      setAiTarget(null);
      setOtd(null);
      router.push(`/place/${target.slug}`, { scroll: false });
      return;
    }
    if (selected) router.replace(MAP_PATH, { scroll: false });
    dismissTip();
    // The address bar carries the place's page (/place/<slug>, or a link that finds it while it is
    // new), so it can be shared and reopened. Opening one from the map adds a history entry, so the
    // phone's Back button closes it; switching places replaces it.
    const url = aiShareUrl(target);
    if (aiTarget || selected || window.location.pathname.startsWith("/place/") || new URLSearchParams(window.location.search).has("place")) {
      window.history.replaceState(window.history.state, "", withCampaign(url));
    } else {
      window.history.pushState(window.history.state, "", url);
      openedHere.current = true;
    }
    setOtd(null);
    setOtdPlace(null);
    setTimeline(null);
    setAiTarget(target);
    focus(target.lng, target.lat, zoom);
  }

  // ── "On this day" ───────────────────────────────────────────────────────────────────────
  /**
   * The address of the list, or of a story. Opened from a date in the list, it carries that date
   * (on=MM-DD: the story shows that day's title) and the step it starts at.
   */
  const otdUrl = (slug: string | null, at?: { md: string; step: number | null }) =>
    slug ? `/map?event=${encodeURIComponent(slug)}${at?.md ? `&on=${at.md}` : ""}${at?.step ? `&step=${at.step}` : ""}` : "/map?day=today";
  /** Opens the list (from the button) or an event (from the list or a shared link). */
  function openOtd(slug: string | null, place?: { lat: number; lng: number } | null, at?: { md: string; step: number | null }) {
    setTripsList(false);
    setCollPanel(false);
    setTimeOpen(false);
    endTrip();
    // আজকের দিনে's list (the menu) ends the time map; an event opened from the time map keeps it.
    if (!slug) setTime(null);
    // The day's events and timelines are all over the country: the chosen area steps aside (Back returns to it).
    setArea(NO_AREA);
    setAreaInfo(false);
    if (selected) router.replace(MAP_PATH, { scroll: false });
    dismissTip();
    const url = otdUrl(slug, at);
    const p = new URLSearchParams(window.location.search);
    // From the plain map: a new history entry (Back closes it). Inside the panel or a story: replace.
    if (otd || aiTarget || p.has("event") || p.has("day") || p.has("place")) {
      window.history.replaceState(window.history.state, "", withCampaign(url));
    } else {
      window.history.pushState(window.history.state, "", url);
      openedHere.current = true;
    }
    setAiTarget(null);
    setOtd({ slug });
    setOtdPlace(place ?? null);
    if (place) focus(place.lng, place.lat, Math.max(mapRef.current?.getZoom() ?? 13, 13));
  }
  function closeOtd() {
    setOtd(null);
    setOtdPlace(null);
    setTimeline(null);
    focusPoint.current = null;
    if (openedHere.current) {
      quietPop.current = true;
      window.history.back();
    }
    else window.history.replaceState(window.history.state, "", withCampaign(MAP_PATH));
    openedHere.current = false;
  }

  function closeAi() {
    setAiTarget(null);
    focusPoint.current = null;
    // Opened from a visit plan: back to the plan.
    if (trip) setTripOpen(true);
    // Opened from the map: step back to the map's own entry (an area's page stays as it was, its
    // panel closed). Opened from a shared link: the address goes back to the chosen area, or the map.
    if (openedHere.current) {
      quietPop.current = true;
      window.history.back();
    } else {
      const { division, district } = areaRef.current;
      const back = district ? areaPath("district", district) : division ? areaPath("division", division) : MAP_PATH;
      window.history.replaceState(window.history.state, "", withCampaign(back));
    }
    openedHere.current = false;
  }

  /** For Back/Forward (registered once): the plan's district, and how to end it. */
  const tripEnd = useRef<{ district: string | null; end: () => void }>({ district: null, end: () => {} });
  useEffect(() => {
    tripEnd.current = { district: trip?.district ?? null, end: endTrip };
  });
  const curatedRef = useRef(curated);
  const initialAiRef = useRef(initialAi);
  const initialAreaRef = useRef(initialArea);
  // Back/forward: the story follows the address bar (Back from a story returns to the plain map).
  useEffect(() => {
    const onPop = () => {
      const quiet = quietPop.current;
      quietPop.current = false;
      const params = new URLSearchParams(window.location.search);
      const areaHere = areaFromPath(window.location.pathname) ?? tripFromPath(window.location.pathname);
      const at = params.get("at")?.split(",").map(Number);
      const name = params.get("place");
      const slug = window.location.pathname.match(/^\/place\/([^/]+)/)?.[1];
      if (slug) {
        // A hand-written place is its own route (Next shows it); an AI place is loaded by its address.
        setOtd(null);
        setTimeline(null);
        if (curatedRef.current.includes(slug)) return setAiTarget(null);
        fetch(`/api/place/${slug}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { target?: AiTarget; place?: AiPlace } | null) => {
            if (!d?.target || !d.place) return setAiTarget(null);
            setPreload({ key: `${d.target.name}@${d.target.lat},${d.target.lng}`, place: d.place });
            setAiTarget(d.target);
          })
          .catch(() => setAiTarget(null));
      } else if (name && at?.length === 2 && at.every(Number.isFinite)) {
        setOtd(null);
        setTimeline(null);
        setAiTarget({ name, lat: at[0], lng: at[1], kind: params.get("kind") ?? undefined });
      } else if (params.has("event") || params.has("day")) {
        setAiTarget(null);
        setOtd({ slug: params.get("event") });
        if (!params.has("event")) setOtdPlace(null);
      } else {
        setAiTarget(null);
        setOtd(null);
        setOtdPlace(null);
        setTimeline(null);
        focusPoint.current = null;
        openedHere.current = false;
        // A division's or district's page, or the whole country.
        if (!params.has("collection")) areaFromHistory.current(areaHere, quiet);
        // Away from the plan's district: the plan ends.
        if (tripEnd.current.district && areaHere?.slug !== tripEnd.current.district) tripEnd.current.end();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** A general map search result: the map moves there (close enough for its pins); no story is written. */
  function openGeo(r: GeoResult) {
    mapRef.current?.flyTo({ center: [r.lng, r.lat], zoom: Math.max(r.zoom, PIN_MIN_ZOOM + 1.5), duration: 1200 });
  }
  /** One of the site's own places or events, from search: it opens. */
  function openSiteHit(hit: SiteHit) {
    if (hit.type === "place") openPlacePage(hit.slug, "search");
    else openOtd(hit.slug, null);
  }

  /**
   * A place's page, opened in the map (a link to /place/<slug> from "On this day"): a hand-written
   * page is its own route; a map story is loaded and opened like a click on it.
   */
  async function openPlacePage(slug: string, source: PlaceSource) {
    if (curatedRef.current.includes(slug)) {
      // A hand-written page opens on its own route; the map still moves to it when we know where it is.
      const at = exploreRef.current?.pins.find((p) => p.slug === slug);
      if (at) focus(at.lng, at.lat, 15);
      return openAi({ name: slug, lat: 0, lng: 0, slug }, undefined, source);
    }
    const d = await fetch(`/api/place/${slug}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ target?: AiTarget; place?: AiPlace }>) : null))
      .catch(() => null);
    if (!d?.target || !d.place) return router.push(`/place/${slug}`);
    setPreload({ key: `${d.target.name}@${d.target.lat},${d.target.lng}`, place: d.place });
    openAi(d.target, 15, source);
  }
  const openPlaceRef = useRef(openPlacePage);
  useEffect(() => {
    openPlaceRef.current = openPlacePage;
  });
  useEffect(() => {
    const onOpen = (e: Event) => {
      const { slug, source } = (e as CustomEvent<{ slug: string; source: PlaceSource }>).detail;
      void openPlaceRef.current(slug, source);
    };
    window.addEventListener(OPEN_PLACE, onOpen);
    return () => window.removeEventListener(OPEN_PLACE, onOpen);
  }, []);
  // A year pin of the listed day: that day's event, as from the list.
  const dayEventRef = useRef((slug: string) => {
    void slug;
  });
  useEffect(() => {
    dayEventRef.current = (slug: string) => {
      const e = dayEvents.find((x) => x.slug === slug);
      if (e) openOtd(e.slug, e.lat !== null && e.lng !== null ? { lat: e.lat, lng: e.lng } : null, { md: e.md, step: e.step });
    };
  });
  // Draw the day's events while the list is open (an opened event draws its own timeline instead).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const show = !!otd && !otd.slug;
    const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });
    (map.getSource("day-events") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: show
        ? dayEvents
            .filter((e) => e.lat !== null && e.lng !== null)
            .map((e) => ({
              type: "Feature" as const,
              geometry: { type: "Point" as const, coordinates: [e.lng!, e.lat!] },
              properties: { slug: e.slug, year: e.year ? bn(e.year) : "•", sort: e.year ?? 9999 },
            }))
        : [],
    });
  }, [ready, otd, dayEvents]);
  // The day's list just loaded (arrival, or another day): frame all its events, when they're spread out.
  const framedDay = useRef("");
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !otd || otd.slug) return;
    const at = dayEvents.filter((e) => e.lat !== null && e.lng !== null);
    const key = at.map((e) => e.slug).join(",");
    if (!at.length || key === framedDay.current) return;
    framedDay.current = key;
    const lngs = at.map((e) => e.lng!);
    const lats = at.map((e) => e.lat!);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: freePadding(), maxZoom: 12, duration: 900 },
    );
  }, [ready, otd, dayEvents]);
  // While a collection or an event's timeline is shown, only its own pins: the place pins, the
  // divisions and districts and the day's year labels step aside (at every zoom), and come back after.
  const focused = !!coll || !!timeline || !!time || !!trip;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    if (map.getLayer("day-events")) map.setLayoutProperty("day-events", "visibility", focused ? "none" : "visible");
    // The areas also step aside for the day's list (its year labels are the map then).
    const areasOff = focused || !!otd;
    for (const l of map.getStyle().layers) if (AREA_LAYER_RE.test(l.id)) map.setLayoutProperty(l.id, "visibility", areasOff ? "none" : "visible");
  }, [ready, focused, otd]);

  // Which place pins show. A division alone: none (pick a district). A district: its own places, at
  // any zoom, the rest of the map's pins hidden. Nothing chosen: every pin, from city zoom in. A chip
  // narrows any of these to its kind.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !map.getLayer("pins")) return;
    const chip = pinFilter === null ? null : pinFilter === "video" ? ["get", "video"] : ["in", `,${pinFilter},`, ["get", "categories"]];
    const shape = area.district ? shapes.current?.features.find((f) => f.properties.level === "district" && f.properties.slug === area.district) : undefined;
    const within = shape ? ["within", { type: "Feature", properties: {}, geometry: shape.geometry }] : null;
    const filter = chip && within ? ["all", chip, within] : (chip ?? within);
    const hidden = focused || (!!area.division && !area.district);
    const district = !!area.district;
    for (const id of ["pins", "pin-labels"]) {
      map.setFilter(id, filter as Parameters<MLMap["setFilter"]>[1]);
      map.setLayoutProperty(id, "visibility", hidden ? "none" : "visible");
    }
    map.setLayerZoomRange("pins", district ? 0 : PIN_MIN_ZOOM, 24);
    map.setLayerZoomRange("pin-labels", district ? 0 : PIN_MIN_ZOOM + 1, 24);
    map.setPaintProperty("pins", "icon-opacity", district ? 1 : fadeIn(PIN_MIN_ZOOM));
    map.setPaintProperty("pin-labels", "text-opacity", district ? 1 : fadeIn(PIN_MIN_ZOOM + 1));
    setPreview(null);
  }, [ready, pinFilter, area, focused]);
  // The featured places at country zoom: only on the plain map (not while an area, collection,
  // event, time or plan is shown), and not the one that is open (its own amber pin is drawn).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const show = !focused && !area.division && !otd;
    (map.getSource("featured") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: (show ? (explore?.pins ?? []) : [])
        .filter((p) => !aiTarget || p.slug !== aiTarget.slug)
        .map((p) => ({ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] }, properties: { slug: p.slug, label: p.label } })),
    });
  }, [ready, explore, focused, area.division, otd, aiTarget]);
  // The time map: draw what the chosen time holds (or nothing), frame it, and keep it in the address.
  const timeShown = useMemo(() => (time && timeItems ? itemsIn(timeItems, time, timeShow) : []), [time, timeItems, timeShow]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("time-items") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      // An opened event draws its own timeline: the time map's pins step aside meanwhile.
      features: timeline
        ? []
        : timeShown.map((i) => ({
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: [i.lng, i.lat] },
            properties: { kind: i.kind, slug: i.slug, name: i.name, year: i.year, era: eraOf(i.year), label: timeLabel(i, time) },
          })),
    });
  }, [ready, timeShown, timeline, time]);
  // ▶: the next decade (or month) with something to show, every couple of seconds, to the end.
  useEffect(() => {
    if (!timePlaying || !time || !timeItems) return;
    const t = setTimeout(() => {
      const next = nextStop(time, timeItems, timeShow);
      if (next) setTime(next);
      else setTimePlaying(false);
    }, 1900);
    return () => clearTimeout(t);
  }, [timePlaying, time, timeItems, timeShow]);
  // Framing: the chosen time's places; while playing, the whole era's (the map holds still within an era).
  const framedTime = useRef("");
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !time || !timeItems) return;
    const frame = timePlaying ? itemsIn(timeItems, { era: time.era, decade: null }, timeShow) : timeShown;
    if (!frame.length) return;
    const key = timePlaying ? `play:${time.era}:${timeShow}` : `${time.era}:${time.decade}:${time.month ?? ""}:${timeShow}`;
    if (key === framedTime.current) return;
    framedTime.current = key;
    const lngs = frame.map((i) => i.lng);
    const lats = frame.map((i) => i.lat);
    // Wide screens: the time controls cover the bottom of the map; keep the pins above them.
    const pad = freePadding();
    const wide = window.matchMedia("(min-width: 768px)").matches;
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: wide ? { ...pad, bottom: pad.bottom + 230 } : pad, maxZoom: 11, duration: 900 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reframe only when the chosen time changes
  }, [ready, time, timeShow, timeShown.length, timePlaying, timeItems]);
  useEffect(() => {
    if (!time || (window.location.pathname !== MAP_PATH && !areaFromPath(window.location.pathname))) return;
    const url = `/map?era=${time.era}${time.decade !== null ? `&decade=${time.decade}` : ""}${time.month ? `&month=${time.month}` : ""}`;
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(window.history.state, "", withCampaign(url));
  }, [time]);
  // A shared link (/?era=mughal, /?era=british&decade=1900, /?year=1971): the time map, there.
  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams(window.location.search);
    const era = p.get("era");
    const year = Number(p.get("year"));
    const decade = p.get("decade");
    const month = Number(p.get("month"));
    const sel: TimeSel | null = isTimeEra(era)
      ? { era, decade: decade !== null && /^-?\d+$/.test(decade) ? Number(decade) : null, month: month >= 1 && month <= 12 ? month : null }
      : p.has("year") && Number.isFinite(year)
        ? { era: eraOf(year), decade: getTimeEra(eraOf(year)).to - getTimeEra(eraOf(year)).from < 20 ? null : Math.floor(year / 10) * 10 }
        : null;
    if (sel) queueMicrotask(() => openTime(sel));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the map is ready
  }, [ready]);
  // An event from a place's "এখানে যা ঘটেছিল": its timeline, at the step that happened there.
  const openOtdRef = useRef(openOtd);
  useEffect(() => {
    openOtdRef.current = openOtd;
  });
  useEffect(() => {
    const onOpen = (e: Event) => {
      const { slug, step } = (e as CustomEvent<{ slug: string; step: number | null }>).detail;
      openOtdRef.current(slug, null, step ? { md: "", step } : undefined);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // A place page opened directly (a shared link, a search result): counted once.
  useEffect(() => {
    const t = initialAiRef.current?.target;
    const slug = t?.slug ?? slugOf(window.location.pathname);
    if (slug) track("place_open", { slug, place_name: t?.name, source: "link" });
  }, []);

  /** A place named inside a story ("এখানে যা আছে"): find it near the current one and open it. */
  async function exploreByName(name: string) {
    const near = aiTarget ?? (mapRef.current ? { lat: mapRef.current.getCenter().lat, lng: mapRef.current.getCenter().lng } : undefined);
    const results = await searchPlaces(name, { near, limit: 3 }).catch(() => [] as GeoResult[]);
    const hit = near ? results.find((r) => haversine(near, r) < 10_000) : results[0];
    // One of our places by that name: open it. Otherwise only move the map there (no new story).
    const ours = await fetch(`/api/search?q=${encodeURIComponent(name)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ hits: SiteHit[] }>) : { hits: [] }))
      .catch(() => ({ hits: [] as SiteHit[] }));
    const place = ours.hits.find((h): h is Extract<SiteHit, { type: "place" }> => h.type === "place" && (!near || haversine(near, h) < 10_000));
    if (place) openPlacePage(place.slug, "explore");
    else if (hit) openGeo(hit);
  }

  // The map's click handlers are registered once; this ref always points at the latest openAi.
  const aiRef = useRef(openAi);
  const collStepRef = useRef(stepCollection);
  useEffect(() => {
    aiRef.current = openAi;
    collStepRef.current = stepCollection;
  });

  // ── Collections ────────────────────────────────────────────────────────────────────────
  /** Shows a published collection on the map: only its places, numbered, framed together. */
  async function openCollection(slug: string) {
    setCollLoading(true);
    const r = await fetch(`/api/collections/${encodeURIComponent(slug)}`).catch(() => null);
    const c = r?.ok ? ((await r.json()).collection as PublicCollection) : null;
    setCollLoading(false);
    if (!c || !c.places.length) return;
    leavePanels();
    setCollPanel(true);
    setPinFilter(null);
    setPreview(null);
    setColl(c);
    setCollAt(null);
    track("collection_open", { slug: c.slug });
    if (window.location.pathname === MAP_PATH || areaFromPath(window.location.pathname)) window.history.replaceState(window.history.state, "", withCampaign(`/map?collection=${c.slug}`));
  }
  // ── The time map ───────────────────────────────────────────────────────────────────────
  /** Opens the time map (its list too) at an era or decade: the last one, else ব্রিটিশ, the richest. */
  function openTime(sel?: TimeSel) {
    const next = sel ?? time ?? { era: "british" as const, decade: null };
    if (!time) {
      leavePanels();
      setCollPanel(false);
      if (coll) closeCollection();
      setPinFilter(null);
      setPreview(null);
      track("time_open", { era: next.era });
    }
    setTime(next);
    setTimeOpen(true);
    if (timeItems === null) {
      fetch("/api/time")
        .then((r) => (r.ok ? (r.json() as Promise<{ items: TimeItem[] }>) : { items: [] }))
        .then((d) => setTimeItems(d.items ?? []))
        .catch(() => setTimeItems([]));
    }
  }
  /** Leaves the time map: every pin again. */
  function closeTime() {
    setTime(null);
    setTimeOpen(false);
    setTimePlaying(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("era") || url.searchParams.has("decade") || url.searchParams.has("year")) {
      for (const k of ["era", "decade", "month", "year"]) url.searchParams.delete(k);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }
  /** A place or event from the time map (list or pin): it opens; the time map stays to come back to. */
  function pickTimeItem(i: TimeItem) {
    setTimePlaying(false);
    if (i.kind === "place") openPlacePage(i.slug, "time");
    else openOtd(i.slug, { lat: i.lat, lng: i.lng });
  }
  const timePickRef = useRef(pickTimeItem);
  useEffect(() => {
    timePickRef.current = pickTimeItem;
  });

  // ── "ঘুরে দেখুন" ─────────────────────────────────────────────────────────────────────────
  /** Loads a district's places with the AI's judgement (judged now, the first time: up to a minute). */
  function loadTrip(district: string) {
    setTripStates((all) => ({ ...all, [district]: { status: "loading" } }));
    fetch(`/api/trip/${district}`)
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as Partial<TripData> & { error?: string };
        if (!r.ok || !d.places) throw new Error(d.error || "পরিকল্পনা এখন আনা গেল না। একটু পরে আবার চেষ্টা করুন।");
        setTripStates((all) => ({ ...all, [district]: { status: "ready", places: d.places! } }));
      })
      .catch((e: Error) =>
        setTripStates((all) => ({ ...all, [district]: { status: "error", message: /fetch|network/i.test(e.message) ? "সংযোগ পাওয়া যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।" : e.message } })),
      );
  }
  /** Opens a district's visit plan: the district chosen, its plan on the map and in the panel. */
  function openTrip(district: string, budget?: Budget) {
    const d = getDistrict(district);
    if (!d) return;
    if (selected) router.replace(areaPath("district", district), { scroll: false });
    setTripsList(false);
    setAiTarget(null);
    setOtd(null);
    setOtdPlace(null);
    setTimeline(null);
    setCollPanel(false);
    if (coll) closeCollection();
    if (time) closeTime();
    setPinFilter(null);
    setPreview(null);
    dismissTip();
    setArea({ division: d.division, district });
    setAreaInfo(false);
    if (trip?.district !== district) {
      setTripStart(null);
      setTripNote(null);
    }
    setTrip({ district, budget: budget ?? trip?.budget ?? DEFAULT_BUDGET });
    setTripOpen(true);
    const st = tripStates[district];
    if (!st || st.status === "error") loadTrip(district);
    track("trip_open", { district });
  }
  /** The plan leaves the map (no address change). */
  function endTrip() {
    setTrip(null);
    setTripOpen(false);
    setTripStart(null);
    setTripNote(null);
  }
  /** Closes the plan: back to the district, its own address. */
  function closeTrip() {
    const district = trip?.district;
    endTrip();
    const here = window.location.pathname;
    if (district && (tripFromPath(here) || new URLSearchParams(window.location.search).has("trip"))) {
      window.history.replaceState(window.history.state, "", withCampaign(areaPath("district", district)));
    }
  }
  /** "আমার অবস্থান থেকে": the plan starts where the visitor is, when they are in or near the district. */
  function tripFromMe(fromMe: boolean) {
    setTripNote(null);
    if (!fromMe) return setTripStart(null);
    if (!navigator.geolocation) return setTripNote("এই ব্রাউজারে অবস্থান পাওয়া যায় না।");
    setTripLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setTripLocating(false);
        const here = { lat: coords.latitude, lng: coords.longitude };
        const places = tripState?.status === "ready" ? tripState.places : [];
        const near = places.length ? Math.min(...places.map((p) => haversine(here, p))) : Infinity;
        if (near > 60_000) return setTripNote("আপনি এই জেলা থেকে দূরে আছেন, তাই পথ প্রথম জায়গা থেকেই।");
        setTripStart(here);
      },
      () => {
        setTripLocating(false);
        setTripNote("অবস্থান পাওয়া যায়নি। অনুমতি দেওয়া আছে কি না দেখুন।");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  /** A place of the plan (panel or map): its story opens; the plan comes back when it closes. */
  function pickTripPlace(p: Pick<TripPlace, "name" | "lat" | "lng" | "kind" | "slug">) {
    openAi({ name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, slug: p.slug }, Math.max(mapRef.current?.getZoom() ?? 15, 15), "trip");
  }
  const tripPickRef = useRef(pickTripPlace);
  useEffect(() => {
    tripPickRef.current = pickTripPlace;
  });
  // The plan's address: /district/<slug>/trip (another time than a whole day: ?time=half), so it
  // can be shared and found (not while a place is open: that has its own).
  useEffect(() => {
    if (!trip) return;
    const here = window.location.pathname;
    if (here !== MAP_PATH && !areaFromPath(here) && !tripFromPath(here)) return;
    const url = `${tripPath(trip.district)}${trip.budget === DEFAULT_BUDGET ? "" : `?time=${trip.budget}`}`;
    if (here + window.location.search !== url) window.history.replaceState(window.history.state, "", withCampaign(url));
  }, [trip, aiTarget]);
  // The plan's page (/district/bagerhat/trip?time=half) or an older link (/district/bagerhat?trip=day):
  // that time, and the places when the page had none saved yet.
  useEffect(() => {
    if (!ready) return;
    const p = new URLSearchParams(window.location.search);
    const onPage = tripFromPath(window.location.pathname);
    const old = areaFromPath(window.location.pathname);
    const b = p.get("time") ?? p.get("trip");
    if (onPage) {
      queueMicrotask(() => {
        if (isBudget(b)) setTrip((t) => (t ? { ...t, budget: b } : t));
        if (!tripStates[onPage.slug]) loadTrip(onPage.slug);
      });
    } else if (old?.level === "district" && p.has("trip")) {
      queueMicrotask(() => openTrip(old.slug, isBudget(b) ? b : undefined));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the map is ready
  }, [ready]);
  // Draw the plan: the route, numbered stops, detours (dashed, ringed), the rest small.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    type F = { type: "Feature"; geometry: { type: "Point"; coordinates: number[] } | { type: "LineString"; coordinates: number[][] }; properties: Record<string, string | number> };
    const features: F[] = [];
    if (tripPlan) {
      const at = (p: { lat: number; lng: number }) => [p.lng, p.lat];
      const pt = (p: TripPlace, role: string, num = "", sort = 0): F => ({ type: "Feature", geometry: { type: "Point", coordinates: at(p) }, properties: { role, num, sort, slug: p.slug, name: p.name, label: p.label, kind: p.kind ?? "" } });
      const line = [...(tripStart ? [tripStart] : []), ...tripPlan.stops.map((s) => s.place)].map(at);
      if (line.length > 1) features.push({ type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: { role: "route" } });
      for (const s of tripPlan.stops) for (const t of s.detours) features.push({ type: "Feature", geometry: { type: "LineString", coordinates: [at(s.place), at(t.place)] }, properties: { role: "detour-line" } });
      for (const m of tripPlan.more) features.push(pt(m.place, "more", "", 1));
      for (const s of tripPlan.stops) for (const t of s.detours) features.push(pt(t.place, "detour", "", 2));
      tripPlan.stops.forEach((s, i) => features.push(pt(s.place, "stop", (i + 1).toLocaleString("bn-BD"), 3)));
      if (tripStart) features.push({ type: "Feature", geometry: { type: "Point", coordinates: at(tripStart) }, properties: { role: "start", num: "", sort: 4 } });
    }
    (map.getSource("trip") as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features } as GeoData);
  }, [ready, tripPlan, tripStart]);
  // Framing: all the district's places of the plan, once they arrive (not again on a new time: the map holds still).
  const framedTrip = useRef("");
  useEffect(() => {
    const map = mapRef.current;
    if (!trip) framedTrip.current = "";
    if (!ready || !map || !trip || tripState?.status !== "ready" || !tripState.places.length) return;
    if (framedTrip.current === trip.district) return;
    framedTrip.current = trip.district;
    const lngs = tripState.places.map((p) => p.lng);
    const lats = tripState.places.map((p) => p.lat);
    areaFrame.current = null;
    focusPoint.current = null;
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: freePadding(), maxZoom: 15, duration: 900 },
    );
  }, [ready, trip, tripState]);

  /** The সংগ্রহ panel with its list (from the menu). */
  function openCollections() {
    leavePanels();
    setCollPanel(true);
  }
  /** Closes a place, the day's events or a hand-written page, for the সংগ্রহ panel (no history games). */
  function leavePanels() {
    if (selected) router.replace(MAP_PATH, { scroll: false });
    setTripsList(false);
    closeTime();
    setArea(NO_AREA);
    setAreaInfo(false);
    setAiTarget(null);
    setOtd(null);
    setOtdPlace(null);
    setTimeline(null);
    endTrip();
    dismissTip();
  }
  /** Back to every pin. */
  function closeCollection() {
    setColl(null);
    setCollAt(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("collection")) {
      url.searchParams.delete("collection");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }
  /** Opens the collection's place number i + 1 (as clicking its pin does). */
  function stepCollection(i: number) {
    const p = coll?.places[i];
    if (!p) return;
    setCollAt(i);
    setCollPanel(false);
    openAi(pinTarget(p), Math.max(mapRef.current?.getZoom() ?? 15, 15), "collection");
  }
  // The home page's links: /map?view=collections (the list), /map?view=time (the time map).
  useEffect(() => {
    if (!ready) return;
    const view = new URLSearchParams(window.location.search).get("view");
    if (view === "collections") queueMicrotask(() => openCollections());
    else if (view === "time") queueMicrotask(() => openTime());
    else if (view === "trips") queueMicrotask(() => openTripsList());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the map is ready
  }, [ready]);
  /** The home page's search (/map?q=…): the search box opens with it. */
  const [startQuery, setStartQuery] = useState<string | undefined>(undefined);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")?.trim();
    if (q) queueMicrotask(() => setStartQuery(q.slice(0, 80)));
  }, []);
  // A shared link (/?collection=<slug>): open it once the map is ready.
  useEffect(() => {
    if (!ready) return;
    const slug = new URLSearchParams(window.location.search).get("collection");
    if (slug) queueMicrotask(() => openCollection(slug));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the map is ready
  }, [ready]);
  // Draw the collection (or nothing), hide the other pins meanwhile, and frame all its places.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("collection") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: (coll?.places ?? []).map((p, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [p.lng, p.lat] },
        properties: { i, num: (i + 1).toLocaleString("bn-BD"), label: p.label, label_en: p.label_en ?? p.label },
      })),
    });
    if (!coll) return;
    const lngs = coll.places.map((p) => p.lng);
    const lats = coll.places.map((p) => p.lat);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: freePadding(), maxZoom: 15, duration: 900 },
    );
  }, [ready, coll]);

  // Create the map once; maplibre-gl is loaded only on this page.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // The visitor's saved choice, else Bangla (the map is for Bangla readers first).
      const lang = initialMapLang("bn", false);
      mapLangRef.current = lang;
      setMapLangState(lang);
      const [maplibregl, style, areaShapes] = await Promise.all([import("maplibre-gl"), loadStyle(lang), import("@/lib/bd-area-shapes")]);
      if (cancelled || !container.current) return;
      shapes.current = { features: areaShapes.AREA_SHAPES.features, districtAt: areaShapes.districtAt };
      // Where the map opens: a place page on its place; an area's page on that area; else the whole country.
      const firstArea = initialAreaRef.current ? (initialAreaRef.current.level === "district" ? getDistrict(initialAreaRef.current.slug) : getDivision(initialAreaRef.current.slug)) : undefined;
      // Copied to public/ by the predev/prebuild scripts (MapLibre 6 ships its worker separately).
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
      const map = new maplibregl.Map({
        container: container.current,
        style,
        ...(initialAiRef.current ? { center: OLD_DHAKA, zoom: 13.5 } : { bounds: firstArea ? boundsOf(firstArea) : BD_BOUNDS, fitBoundsOptions: { padding: 32 } }),
        // Bangladesh only (lib/region.ts): the map stays over Bangladesh and can't zoom out past it.
        minZoom: BANGLADESH_ONLY ? BD_MIN_ZOOM : MIN_ZOOM,
        maxBounds: BANGLADESH_ONLY ? MAX_BOUNDS : undefined,
        renderWorldCopies: !BANGLADESH_ONLY,
        attributionControl: { compact: true },
        // A flat, north-up map: no turning or tilting (right-drag, ctrl-drag, two-finger twist), which
        // left visitors with a sideways map and no way back.
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
      });
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      // Bottom right, out of the way of search; hidden on touch screens (see globals.css).
      // Safety net: if the map is ever turned or tilted anyway, a compass appears to put it straight.
      const straighten = () => setTurned(Math.abs(map.getBearing()) > 0.5 || map.getPitch() > 0.5);
      map.on("rotate", straighten);
      map.on("pitch", straighten);
      mapRef.current = map;
      // Handy for debugging and browser tests in development.
      if (process.env.NODE_ENV === "development") (window as unknown as { __map: MLMap }).__map = map;

      map.on("load", () => {
        // Bangladesh only: everything outside the border is covered with the map's own blank ground
        // colour, with a hairline along the border. The cover goes under the base map's labels, so
        // names near the border are drawn whole; place names outside Bangladesh are filtered out.
        if (BANGLADESH_ONLY) {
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
        // Divisions and districts (see area-layers.ts): under our pins, over the base map.
        addAreaLayers(map, areaShapes.AREA_SHAPES.features, { accent: THEME.accent, ink: THEME.ink, white: THEME.white, ground: THEME.mapGround, line: THEME.borderLine });
        fetch("/api/pins/areas")
          .then((res) => (res.ok ? (res.json() as Promise<AreaCountsData>) : null))
          .then((d) => d && setAreaCounts(d))
          .catch(() => {});
        // A tap that isn't on one of our pins picks the division or district under it.
        const ownLayers = ["featured", "pins", "coll-pins", "day-events", "time-places", "time-events", "trip-dots", ...EVENT_CLICK_LAYERS];
        map.on("click", (e) => {
          const layers = ownLayers.filter((id) => map.getLayer(id));
          if (map.queryRenderedFeatures(e.point, { layers }).length) return;
          const hit = areaAt(map, e.point);
          if (hit) tapAreaRef.current(hit);
        });
        // Desktop: the shape under the pointer lights up (not the one already chosen).
        let hoverKey: string | null = null;
        const setHover = (key: string | null) => {
          if (hoverKey) map.setFeatureState({ source: "area-shapes", id: hoverKey }, { hover: false });
          hoverKey = key;
          if (key) map.setFeatureState({ source: "area-shapes", id: key }, { hover: true });
        };
        map.on("mousemove", AREA_HIT_LAYER, (e: MapLayerMouseEvent) => {
          const p = e.features?.[0]?.properties as { level: AreaLevel; slug: string } | undefined;
          const { division, district } = areaRef.current;
          const chosen = p && (p.slug === district || (p.level === "division" && p.slug === division));
          const key = p && !chosen ? `${p.level}:${p.slug}` : null;
          if (key !== hoverKey) setHover(key);
          if (!map.queryRenderedFeatures(e.point, { layers: ["pins"].filter((id) => map.getLayer(id)) }).length) map.getCanvas().style.cursor = key ? "pointer" : "";
        });
        map.on("mouseleave", AREA_HIT_LAYER, () => {
          setHover(null);
          map.getCanvas().style.cursor = "";
        });
        map.addSource("pins", { type: "geojson", data: toGeoJSON([]) });
        // Pins are local places: shown from city zoom in (they fade in), never stacked on top of a
        // country when the map shows a continent or the world (a chosen district shows its own at once).
        // Markers in the logo's pin shape: every place the same (visitors aren't told which ones the
        // admin has reviewed). Numbered ones (areas, collections): a bigger pin with the number in its head.
        const marker = (id: string, m: Parameters<typeof pinImage>[0]) => {
          const { image, pixelRatio } = pinImage(m);
          if (!map.hasImage(id)) map.addImage(id, image, { pixelRatio });
        };
        marker("pin-place", { width: 20, fill: THEME.accent, stroke: THEME.white, strokeWidth: 2, dot: THEME.white });
        marker("pin-number", { width: 30, fill: THEME.accent, stroke: THEME.white, strokeWidth: 2 });
        // Each image has a few px of room below the tip (for the outline and shadow): moved down by
        // that much, the tip sits exactly on the place. PIN_NUMBER_HEAD: tip to the head's centre.
        const TIP: [number, number] = [0, 4];
        const PIN_NUMBER_HEAD = (1 - HEAD_Y) * ((30 * 60) / 48);
        map.addLayer({
          id: "pins",
          type: "symbol",
          source: "pins",
          minzoom: PIN_MIN_ZOOM,
          layout: {
            "icon-image": "pin-place",
            "icon-anchor": "bottom",
            "icon-offset": TIP,
            "icon-size": ["interpolate", ["linear"], ["zoom"], PIN_MIN_ZOOM, 0.8, 15, 1],
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
          paint: { "icon-opacity": fadeIn(PIN_MIN_ZOOM) },
        });
        map.addLayer({
          id: "pin-labels",
          type: "symbol",
          source: "pins",
          // Names a step later than the dots, once there is room for them.
          minzoom: PIN_MIN_ZOOM + 1,
          layout: {
            "text-field": ["get", mapLangRef.current === "en" ? "label_en" : "label"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 14,
            "text-offset": [0, 0.35],
            "text-anchor": "top",
            "text-optional": true,
          },
          paint: {
            "text-color": THEME.ink,
            "text-halo-color": THEME.white,
            "text-halo-width": 1.5,
            "text-opacity": fadeIn(PIN_MIN_ZOOM + 1),
          },
        });
        // The number sits in the pin's round head: as far above the point as the head is (in ems of the
        // 13 px text), scaled with the pin.
        const headEm = (scale: number, size = 13) => -((PIN_NUMBER_HEAD * scale) / size);
        // A collection's places: numbered pins (above everything of ours), names under them.
        map.addSource("collection", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "coll-pins",
          type: "symbol",
          source: "collection",
          layout: {
            "icon-image": "pin-number",
            "icon-anchor": "bottom",
            "icon-offset": TIP,
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "text-field": ["get", "num"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 13,
            "text-offset": [0, headEm(1)],
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: { "text-color": THEME.white },
        });
        map.addLayer({
          id: "coll-labels",
          type: "symbol",
          source: "collection",
          layout: {
            "text-field": ["get", mapLangRef.current === "en" ? "label_en" : "label"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 14,
            "text-offset": [0, 0.35],
            "text-anchor": "top",
            "text-optional": true,
          },
          paint: { "text-color": THEME.ink, "text-halo-color": THEME.white, "text-halo-width": 1.5 },
        });
        // The listed day's events (আজকের দিনে): a dark label with the year, on top of everything of ours.
        const pill = pillImage({ fill: THEME.ink });
        if (!map.hasImage("year-pill")) map.addImage("year-pill", pill.image, pill.options);
        map.addSource("day-events", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "day-events",
          type: "symbol",
          source: "day-events",
          layout: {
            "icon-image": "year-pill",
            "icon-text-fit": "both",
            "icon-text-fit-padding": [2, 7, 1, 7],
            "icon-anchor": "bottom",
            "text-anchor": "bottom",
            "text-offset": [0, -0.35],
            "text-field": ["get", "year"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 13,
            // Two events on one spot: the earlier one shows; zooming in separates them.
            "symbol-sort-key": ["get", "sort"],
          },
          paint: { "text-color": THEME.white },
        });
        // The time map: places as pins in their era's colour, events as dark year labels.
        for (const e of TIME_ERAS) marker(`pin-era-${e.id}`, { width: 20, fill: e.hex, stroke: THEME.white, strokeWidth: 2, dot: THEME.white });
        map.addSource("time-items", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "time-places",
          type: "symbol",
          source: "time-items",
          filter: ["==", ["get", "kind"], "place"],
          layout: {
            "icon-image": ["concat", "pin-era-", ["get", "era"]],
            "icon-anchor": "bottom",
            "icon-offset": TIP,
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "text-field": ["get", "name"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 13,
            "text-offset": [0, 0.35],
            "text-anchor": "top",
            "text-optional": true,
          },
          paint: { "text-color": THEME.ink, "text-halo-color": THEME.white, "text-halo-width": 1.5, "text-opacity": ["step", ["zoom"], 0, 10, 1] },
        });
        map.addLayer({
          id: "time-events",
          type: "symbol",
          source: "time-items",
          filter: ["==", ["get", "kind"], "event"],
          layout: {
            "icon-image": "year-pill",
            "icon-text-fit": "both",
            "icon-text-fit-padding": [2, 7, 1, 7],
            "icon-anchor": "bottom",
            "text-anchor": "bottom",
            "text-offset": [0, -0.35],
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 13,
            "symbol-sort-key": ["get", "year"],
          },
          paint: { "text-color": THEME.white },
        });
        for (const id of ["time-places", "time-events"]) {
          map.on("click", id, (e: MapLayerMouseEvent) => {
            const p = e.features?.[0]?.properties as { kind: "place" | "event"; slug: string; name: string; year: number } | undefined;
            const g = e.features?.[0]?.geometry;
            if (p && g?.type === "Point") timePickRef.current({ kind: p.kind, slug: p.slug, name: p.name, year: p.year, lng: g.coordinates[0], lat: g.coordinates[1] });
          });
          map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
        }
        // "ঘুরে দেখুন": the route, detours (dashed), and the places: numbered stops, ringed detours, small grey for later.
        map.addSource("trip", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "trip-route",
          type: "line",
          source: "trip",
          filter: ["==", ["get", "role"], "route"],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": THEME.accent, "line-width": 4, "line-opacity": 0.8 },
        });
        map.addLayer({
          id: "trip-detours",
          type: "line",
          source: "trip",
          filter: ["==", ["get", "role"], "detour-line"],
          layout: { "line-cap": "round" },
          paint: { "line-color": THEME.accent, "line-width": 2.5, "line-dasharray": [1.5, 2] },
        });
        map.addLayer({
          id: "trip-dots",
          type: "circle",
          source: "trip",
          filter: ["==", ["geometry-type"], "Point"],
          layout: { "circle-sort-key": ["get", "sort"] },
          paint: {
            "circle-radius": ["match", ["get", "role"], "stop", 13, "detour", 8, "start", 6, 6],
            "circle-color": ["match", ["get", "role"], "stop", THEME.accent, "detour", THEME.white, "start", THEME.ink, "#b3aac9"],
            "circle-stroke-color": ["match", ["get", "role"], "detour", THEME.accent, THEME.white],
            "circle-stroke-width": ["match", ["get", "role"], "detour", 3, 2],
          },
        });
        map.addLayer({
          id: "trip-num",
          type: "symbol",
          source: "trip",
          filter: ["==", ["get", "role"], "stop"],
          layout: { "text-field": ["get", "num"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-allow-overlap": true, "text-ignore-placement": true },
          paint: { "text-color": THEME.white },
        });
        map.addLayer({
          id: "trip-names",
          type: "symbol",
          source: "trip",
          filter: ["all", ["==", ["geometry-type"], "Point"], ["!=", ["get", "role"], "start"]],
          layout: {
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Bold"],
            "text-size": ["match", ["get", "role"], "stop", 14, 12],
            "text-offset": [0, 1.2],
            "text-anchor": "top",
            "text-optional": true,
            "symbol-sort-key": ["-", 10, ["get", "sort"]],
          },
          paint: { "text-color": ["match", ["get", "role"], "more", "#5f6369", THEME.ink], "text-halo-color": THEME.white, "text-halo-width": 1.5 },
        });
        map.on("click", "trip-dots", (e: MapLayerMouseEvent) => {
          const f = e.features?.find((x) => x.properties?.slug);
          const g = f?.geometry;
          const p = f?.properties as { slug: string; name: string; kind: string } | undefined;
          if (p && g?.type === "Point") tripPickRef.current({ slug: p.slug, name: p.name, kind: p.kind || undefined, lng: g.coordinates[0], lat: g.coordinates[1] });
        });
        map.on("mouseenter", "trip-dots", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "trip-dots", () => (map.getCanvas().style.cursor = ""));
        map.on("click", "day-events", (e: MapLayerMouseEvent) => {
          const slug = e.features?.[0]?.properties?.slug;
          if (typeof slug === "string") dayEventRef.current(slug);
        });
        map.on("mouseenter", "day-events", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "day-events", () => (map.getCanvas().style.cursor = ""));
        map.on("click", "coll-pins", (e: MapLayerMouseEvent) => {
          const i = e.features?.[0]?.properties?.i;
          if (typeof i === "number") collStepRef.current(i);
        });
        map.on("mouseenter", "coll-pins", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "coll-pins", () => (map.getCanvas().style.cursor = ""));
        map.on("click", "pins", (e: MapLayerMouseEvent) => {
          setPreview(null);
          const f = e.features?.[0];
          if (!f || f.geometry.type !== "Point") return;
          const [lng, lat] = f.geometry.coordinates as [number, number];
          const { name, kind, label, verified, slug } = f.properties as { name: string; kind: string; label: string; verified: boolean; slug?: string };
          aiRef.current(pinTarget({ name, lat, lng, kind: kind || undefined, label, verified, slug: slug || undefined }), undefined, "pin");
        });
        // Squares of pins: fetched for what is on screen, after every move (and once now).
        map.on("moveend", () => loadPinsRef.current());
        loadPinsRef.current();
        // Names on the base map are background only: stories open from our pins, collections,
        // events and search (not from any name on the map).
        map.addSource("ai-target", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        // Drawn under the reviewed pins: on a pin it reads as one ring around it, elsewhere as its own marker.
        map.addLayer({
          id: "ai-target",
          type: "circle",
          source: "ai-target",
          paint: { "circle-radius": 13, "circle-color": "rgba(255,198,92,0.25)", "circle-stroke-color": FEATURED, "circle-stroke-width": 2 },
        }, "pins");
        // A solid centre dot, so the exact spot is clear at any zoom.
        map.addLayer({
          id: "ai-target-dot",
          type: "circle",
          source: "ai-target",
          paint: { "circle-radius": 4, "circle-color": FEATURED, "circle-stroke-color": THEME.ink, "circle-stroke-width": 1.5 },
        }, "pins");
        // Desktop hover preview: a small card above the pin (below it near the top of the map).
        let hovered = "";
        const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
        map.on("mouseenter", "pins", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "pins", () => {
          map.getCanvas().style.cursor = "";
          hovered = "";
          setPreview(null);
        });
        map.on("mousemove", "pins", (e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (!canHover || !f || f.geometry.type !== "Point") return;
          const p = f.properties as { name: string; label: string; label_en: string; line: string; thumb: string; verified: boolean; likes: number };
          const key = `${p.name}@${(f.geometry.coordinates as number[]).join(",")}`;
          if (key === hovered) return;
          hovered = key;
          if (tooltip.current) tooltip.current.hidden = true;
          const at = map.project(f.geometry.coordinates as [number, number]);
          const width = map.getContainer().clientWidth;
          setPreview({
            label: mapLangRef.current === "en" ? p.label_en : p.label,
            line: p.line || undefined,
            thumb: p.thumb || undefined,
            verified: p.verified,
            likes: p.likes || undefined,
            x: Math.min(Math.max(at.x, 140), width - 140),
            y: at.y,
            below: at.y < (p.thumb ? 330 : 200),
          });
        });
        map.on("movestart", () => {
          hovered = "";
          setPreview(null);
        });
        // Chips only where pins show.
        const zoomed = () => setPinsShown(map.getZoom() >= PIN_MIN_ZOOM);
        map.on("zoomend", zoomed);
        zoomed();
        // Event timelines (On this day): drawn under the pins, over the base map.
        addEventLayers(map, THEME.white, THEME.ink);
        for (const id of EVENT_LAYERS) if (map.getLayer(id)) map.moveLayer(id, "ai-target");
        // A step's pin opens that step (its card on the map; the panel follows).
        for (const id of EVENT_CLICK_LAYERS) {
          map.on("click", id, (e: MapLayerMouseEvent) => {
            const i = e.features?.find((f) => f.properties?.step !== undefined)?.properties?.step;
            if (i === undefined) return;
            e.preventDefault();
            window.dispatchEvent(new CustomEvent(STEP_REQUEST, { detail: Number(i) }));
          });
          map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
        }
        // Bangladesh only: zoomed out no further than the whole country fills the map, and kept over it.
        if (BANGLADESH_ONLY) {
          lockToBangladesh(map);
          let t: ReturnType<typeof setTimeout> | undefined;
          map.on("resize", () => {
            clearTimeout(t);
            t = setTimeout(() => lockToBangladesh(map), 150);
          });
        }
        // The featured places, amber, at country zoom (city zoom shows every pin instead).
        map.addSource("featured", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        marker("pin-featured", { width: 22, fill: FEATURED, stroke: THEME.ink, strokeWidth: 1.5, dot: THEME.ink });
        map.addLayer({
          id: "featured",
          type: "symbol",
          source: "featured",
          maxzoom: PIN_MIN_ZOOM,
          layout: {
            "icon-image": "pin-featured",
            "icon-anchor": "bottom",
            "icon-offset": TIP,
            "icon-allow-overlap": true,
            "text-field": ["get", "label"],
            "text-font": ["Noto Sans Bold"],
            "text-size": 12.5,
            "text-offset": [0, 0.3],
            "text-anchor": "top",
            "text-optional": true,
          },
          paint: { "text-color": THEME.ink, "text-halo-color": THEME.white, "text-halo-width": 1.5 },
        });
        map.on("click", "featured", (e: MapLayerMouseEvent) => {
          const slug = e.features?.[0]?.properties?.slug;
          if (typeof slug === "string") void openPlaceRef.current(slug, "pin");
        });
        map.on("mouseenter", "featured", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "featured", () => (map.getCanvas().style.cursor = ""));
        // The open place: an amber pin over its ring.
        marker("pin-selected", { width: 26, fill: FEATURED, stroke: THEME.ink, strokeWidth: 1.5, dot: THEME.ink });
        map.addLayer({
          id: "ai-target-pin",
          type: "symbol",
          source: "ai-target",
          layout: { "icon-image": "pin-selected", "icon-anchor": "bottom", "icon-offset": TIP, "icon-allow-overlap": true, "icon-ignore-placement": true },
        });
        setReady(true);
        setMapObj(map);

        // A place page (/place/<slug>): its story is already open; centre the map on it.
        if (initialAiRef.current) {
          const t = initialAiRef.current.target;
          focus(t.lng, t.lat, 15);
          return;
        }
        // An area's page: chosen already, its panel open; frame it beside the panel.
        if (firstArea) {
          frameAreaRef.current(boundsOf(firstArea), true);
          return;
        }
        // An older shared AI story link (/?place=…&at=lat,lng) reopens that story.
        const params = new URLSearchParams(window.location.search);
        const at = params.get("at")?.split(",").map(Number);
        const shared = params.get("place");
        // (Bangladesh only: a link to a place elsewhere just opens the map.)
        // A shared "On this day" link (/?event=slug or /?day=…) reopens that panel.
        if (params.has("event") || params.has("day")) {
          setOtd({ slug: params.get("event") });
          return;
        }
        if (shared && at?.length === 2 && at.every(Number.isFinite) && inRegion(at[0], at[1])) {
          aiRef.current({ name: shared, lat: at[0], lng: at[1], kind: params.get("kind") ?? undefined }, 15, "link");
          return;
        }
        // A place by its page address (/map?place=<slug>, the home page's pins): the map zooms to it, its story open.
        if (shared && !at && isPlaceSlug(shared)) {
          void openPlaceRef.current(shared, "link");
          return;
        }
        // The plain home page opens on the whole country, its divisions to pick from. (আজকের দিনে
        // opens from its button.)

      });
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);


  // Ring around the place the AI is writing about.
  useEffect(() => {
    if (!ready) return;
    (mapRef.current?.getSource("ai-target") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: (aiTarget ?? (timeline && timeline.step >= 0 ? null : otdPlace))
        ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [(aiTarget ?? otdPlace)!.lng, (aiTarget ?? otdPlace)!.lat] } }]
        : [],
    });
  }, [ready, aiTarget, otdPlace, timeline]);

  // Draw the open event's timeline up to its current step, and frame that step. With no timeline
  // (or after the event closes) the layers are emptied and the base map comes back to full strength.
  const shownStep = timeline && timeline.step >= 0 ? timeline.event.steps[timeline.step] : undefined;
  /** The base map's own label/pin opacities, saved before dimming them for a timeline. */
  const baseOpacity = useRef(new Map<string, unknown>());
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const steps = (timeline?.event.steps ?? []) as unknown as TimelineStep[];
    // Every step at once, numbered and joined in order (the current one stands out); phones too, so
    // the shape of the story is visible behind the sheet.
    drawSteps(map, steps, timeline?.event.phases ?? [], timeline && timeline.step >= 0 ? timeline.step : -1, { all: true });
    // While a timeline plays, the rest of the map steps back (still clickable). Each layer's own
    // opacity is remembered once and put back exactly when the timeline ends.
    const dim = !!timeline && timeline.step >= 0;
    const targets = map
      .getStyle()
      .layers.filter((l) => !EVENT_LAYERS.includes(l.id) && (/^(poi|label_|highway-name|water_name|waterway)/.test(l.id) || l.id === "pins" || l.id === "pin-labels"))
      .map((l) => ({ id: l.id, prop: (l.type === "circle" ? "circle-opacity" : l.id === "pins" ? "icon-opacity" : "text-opacity") as "circle-opacity" | "text-opacity" | "icon-opacity" }))
      .filter(({ id }) => map.getLayer(id)?.type === "circle" || map.getLayer(id)?.type === "symbol");
    for (const { id, prop } of targets) {
      const key = `${id}|${prop}`;
      if (!baseOpacity.current.has(key)) baseOpacity.current.set(key, map.getPaintProperty(id, prop) ?? 1);
      map.setPaintProperty(id, prop, (dim ? 0.4 : baseOpacity.current.get(key)) as number);
    }
    if (!timeline) eventFrame.current = null;
    // Pins that overlap at one zoom don't at another: re-spread them after each zoom.
    if (!timeline || timeline.step < 0) return;
    const redraw = () => drawSteps(map, steps, timeline.event.phases, timeline.step, { all: true });
    map.on("zoomend", redraw);
    return () => {
      map.off("zoomend", redraw);
    };
  }, [ready, timeline]);
  // Opening an event: frame ALL its places (the whole story at a glance). Then, for each new step,
  // move only if its place is out of the free part of the map (unknown places never move it).
  const framedEvent = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !shownStep || !timeline) return;
    const steps = timeline.event.steps as unknown as TimelineStep[];
    if (framedEvent.current !== timeline.event.slug) {
      framedEvent.current = timeline.event.slug;
      const all = allBounds(steps);
      if (all) return frameStep(all);
    }
    const b = stepBounds(shownStep as unknown as TimelineStep);
    if (!b) return;
    const pad = freePadding();
    const box = map.getContainer().getBoundingClientRect();
    const inView = [b[0], b[1]].every(([lng, lat]) => {
      const p = map.project([lng, lat]);
      return p.x >= pad.left && p.x <= box.width - pad.right && p.y >= pad.top && p.y <= box.height - pad.bottom;
    });
    if (!inView) frameStep(b);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reframe only when the step changes
  }, [ready, shownStep]);
  useEffect(() => {
    if (!timeline) framedEvent.current = null;
  }, [timeline]);

  const areaLevel: AreaLevel | null = area.district ? "district" : area.division ? "division" : null;
  const areaSlug = area.district ?? area.division;
  const panelOpen = Boolean(selected || aiTarget || otd || collPanel || timeOpen || tripOpen || tripsList || (areaInfo && areaSlug));
  const section: MapSection = otd ? "otd" : coll || collPanel ? "collections" : time || timeOpen ? "time" : "map";
  const tabBar = !panelOpen;
  const railActive: RailItem = tripsList || trip ? "trips" : section;

  /** ঘুরে দেখুন: the districts with a plan (the panel's list). */
  function openTripsList() {
    leavePanels();
    setCollPanel(false);
    if (coll) closeCollection();
    setTripsList(true);
  }
  /** The rail (desktop) and the tab bar's items. */
  function pickRail(id: RailItem) {
    if (id === "map") plainMap();
    else if (id === "collections") openCollections();
    else if (id === "time") openTime();
    else if (id === "otd") openOtd(null);
    else openTripsList();
  }

  /** "মানচিত্র": the whole country again (closes any panel, the collection and the chosen area), at "/map". */
  function plainMap() {
    setTripsList(false);
    setCollPanel(false);
    closeTime();
    if (coll) closeCollection();
    endTrip();
    if (selected) return router.replace(MAP_PATH, { scroll: false });
    setAiTarget(null);
    setOtd(null);
    setOtdPlace(null);
    setTimeline(null);
    openedHere.current = false;
    showCountry();
  }

  /** Map place names in Bangla or English (our own layers keep theirs). */
  function chooseLang(l: MapLang) {
    mapLangRef.current = l;
    setMapLangState(l);
    saveMapLang(l);
    const map = mapRef.current;
    if (!map) return;
    setMapLang(map, l, (id) => EVENT_LAYERS.includes(id) || AREA_LAYER_RE.test(id) || /^(pins|pin-labels|coll-|time-|trip-|ai-target|outside)/.test(id));
    // Our story pins: their English name in EN (the Bangla one when a story has none).
    for (const id of ["pin-labels", "coll-labels"]) if (map.getLayer(id)) map.setLayoutProperty(id, "text-field", ["get", l === "en" ? "label_en" : "label"]);
  }


  async function nearMe() {
    if (!navigator.geolocation) return setLocError("এই ব্রাউজারে লোকেশন পাওয়া যায় না।");
    setLocating(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        setLocating(false);
        const here = { lat: coords.latitude, lng: coords.longitude };
        setMe(here);
        const map = mapRef.current;
        if (!map) return;
        const maplibregl = await import("maplibre-gl");
        userMarker.current?.remove();
        const dot = document.createElement("div");
        dot.className = "size-4 rounded-full border-2 border-white bg-accent shadow";
        userMarker.current = new maplibregl.Marker({ element: dot }).setLngLat([here.lng, here.lat]).addTo(map);
        map.flyTo({ center: [here.lng, here.lat], zoom: 14 });
      },
      () => {
        setLocating(false);
        setLocError("লোকেশন পাওয়া যায়নি। অনুমতি দেওয়া আছে কি না দেখুন।");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  // "Near me": the closest pinned stories loaded so far (the map flies there first), within 50 km.
  const nearest = me
    ? pins
        .map((p) => ({ p, d: haversine(me, p) }))
        .filter(({ d }) => d < 50_000)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
    : [];

  return (
    <div className={`map-shell relative h-dvh min-h-[420px] w-full overflow-hidden ${tabBar ? "with-tabbar" : ""}`}>
      {/* Desktop: the rail on the left. */}
      <MapRail active={railActive} onPick={pickRail} />
      {/* The map's own area: between the rail and the panel column on desktop, the whole screen on phones. */}
      <div className="absolute inset-y-0 start-0 end-0 md:start-[var(--rail-w)] md:end-[var(--panel-w)]">
      {/* MapLibre's CSS forces position: relative on the map element, so a wrapper does the positioning. */}
      <div className="absolute inset-0">
        <div ref={container} className="map-dots h-full w-full bg-[var(--map-ground)]" aria-label="ঐতিহাসিক স্থানের মানচিত্র" />
      </div>

      {/* The floating top bar: brand, sections, search (with near me), map language, more. Phones: search only. */}
      <div
        ref={overlayRef}
        className="pointer-events-none absolute inset-x-0 top-0 z-30 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:z-auto md:p-4"
      >
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
        <div className="pointer-events-auto w-full min-w-0 md:w-[380px] md:max-w-full md:flex-initial">
          <SearchBox
            key={startQuery ?? ""}
            initialQuery={startQuery}
            leading={
              <>
                <Link href="/" aria-label="Place & Past: হোম পেজ" className="rounded-full md:hidden">
                  <BrandMark />
                </Link>
                <svg viewBox="0 0 20 20" className="hidden size-[18px] shrink-0 text-muted md:ms-2.5 md:block" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <circle cx="9" cy="9" r="5.5" />
                  <path d="m13.2 13.2 3.8 3.8" strokeLinecap="round" />
                </svg>
              </>
            }
            onPickGeo={openGeo}
            onPickSite={openSiteHit}
            // Phones: an open story sheet steps down to its peek height, so results have room.
            onOpen={() => panelOpen && window.dispatchEvent(new CustomEvent(SHEET_REQUEST, { detail: "peek" }))}
            trailing={
              <button
                type="button"
                onClick={nearMe}
                disabled={locating}
                aria-label="আমার কাছে কী আছে"
                title="আমার কাছে"
                className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-accent-soft hover:text-accent active:bg-accent-soft-hover disabled:opacity-60 md:size-10"
              >
                {locating ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-accent-soft-hover border-t-accent" aria-hidden />
                ) : (
                  <svg viewBox="0 0 20 20" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                    <circle cx="10" cy="10" r="5.5" />
                    <circle cx="10" cy="10" r="1.6" fill="currentColor" stroke="none" />
                    <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3" strokeLinecap="round" />
                  </svg>
                )}
              </button>
            }
          />
        </div>
        </div>
        {/* Phones: today's date, a way into আজকের দিনে. */}
        {!panelOpen && !coll && !time && !area.division && <TodayPill data={explore} onClick={() => openOtd(null)} />}

        {!coll && !otd && !timeline && !time && (
          // Where on the map: বাংলাদেশ › বিভাগ › জেলা (phones: not over a sheet).
          <div className={panelOpen ? "hidden md:block" : undefined}>
            <AreaTrail
              sel={area}
              infoOpen={areaInfo}
              hint={false}
              onCountry={() => showCountry()}
              onDivision={(slug) => selectArea("division", slug)}
              onInfo={toggleAreaInfo}
            />
          </div>
        )}

        {coll ? (
          // While its panel is closed (a place is open, or the map alone). Phones: not over a sheet.
          !collPanel && (
            <div className={panelOpen ? "hidden md:block" : undefined}>
              <CollectionBar
                c={coll}
                at={collAt}
                onStep={stepCollection}
                onList={() => {
                  leavePanels();
                  setCollPanel(true);
                  window.history.replaceState(window.history.state, "", withCampaign(`/map?collection=${coll.slug}`));
                }}
                onClose={closeCollection}
              />
            </div>
          )
        ) : (
          (area.district || (pinsShown && !area.division)) &&
          !timeline &&
          !time &&
          !trip && (
            <div className={panelOpen ? "hidden md:block" : undefined}>
              <CategoryChips kinds={pinKinds} videos={pinVideos} value={pinFilter} onChange={setPinFilter} />
            </div>
          )
        )}

        {locError && (
          <p role="alert" className="pointer-events-auto mt-2 w-fit max-w-full rounded-control bg-card px-3 py-2 text-meta text-danger shadow-float">
            {locError}
          </p>
        )}
      </div>

      {preview && !focused && <PinPreview p={preview} />}

      {/* Hover hint over clickable labels (desktop) */}
      <div
        ref={tooltip}
        hidden
        className="pointer-events-none absolute top-0 left-0 z-10 rounded-lg bg-card px-2.5 py-1 text-meta text-ink shadow-menu"
      >
        <span className="font-semibold" /> <span className="text-accent">· বিস্তারিত →</span>
      </div>

      {/* Nearest places after "near me" (hidden while a story is open), above the attribution line. */}
      {!panelOpen && nearest.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(2rem+var(--tabbar-h))] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto mx-auto max-w-md animate-[rise_.3s_var(--ease-out)] rounded-2xl bg-card p-2 shadow-menu">
            <p className="px-2 pt-1 pb-0.5 text-micro font-semibold tracking-wide text-muted">আপনার কাছাকাছি</p>
            <ul>
              {nearest.map(({ p, d }) => (
                <li key={`${p.name}@${p.lat},${p.lng}`}>
                  <button
                    type="button"
                    onClick={() => openAi(pinTarget(p), Math.max(mapRef.current?.getZoom() ?? 15, 15), "nearby")}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2 text-start transition-colors hover:bg-hover active:bg-pressed"
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="size-2 rounded-full bg-accent"
                        aria-hidden
                      />
                      {p.label}
                    </span>
                    <span className="text-meta text-muted">{bnDistance(d)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {/* Wide screens: the current step's card on the map, beside its pin. */}
      {mapObj && timeline && timeline.step >= 0 && <StepPopup map={mapObj} event={timeline.event} step={timeline.step} rightInset={panelWidth()} />}
      {aiTarget && (
        <AiPanel
          target={aiTarget}
          initial={preload && preload.key === `${aiTarget.name}@${aiTarget.lat},${aiTarget.lng}` ? preload.place : undefined}
          onClose={closeAi}
          onExplore={exploreByName}
          // A story saved just now gets its page address: put it in the address bar (same history entry).
          onSlug={(slug) => {
            if (window.location.pathname !== `/place/${slug}`) window.history.replaceState(window.history.state, "", withCampaign(`/place/${slug}${window.location.hash}`));
          }}
        />
      )}
      {areaInfo && areaLevel && areaSlug && !aiTarget && !otd && !collPanel && !tripOpen && (
        <AreaPanel
          key={`${areaLevel}:${areaSlug}`}
          level={areaLevel}
          slug={areaSlug}
          counts={areaCounts}
          pins={districtList}
          initial={areaPreload.current?.key === `${areaLevel}:${areaSlug}` ? areaPreload.current.place : undefined}
          onDistrict={(slug) => selectArea("district", slug)}
          onDivision={(slug) => selectArea("division", slug)}
          onPlace={(p) => openAi(pinTarget(p), Math.max(mapRef.current?.getZoom() ?? 15, 15), "area")}
          onExplore={exploreByName}
          onTrip={areaLevel === "district" ? () => openTrip(areaSlug) : undefined}
          onClose={() => setAreaInfo(false)}
        />
      )}
      {tripOpen && trip && tripState && (
        <TripPanel
          district={trip.district}
          state={tripState}
          plan={tripPlan}
          budget={trip.budget}
          onBudget={(b) => {
            track("trip_budget", { district: trip.district, budget: b });
            setTrip({ ...trip, budget: b });
          }}
          start={tripStart}
          onStart={tripFromMe}
          locating={tripLocating}
          startNote={tripNote}
          onPick={pickTripPlace}
          onRetry={() => loadTrip(trip.district)}
          onBack={() => {
            const d = trip.district;
            closeTrip();
            setAreaInfo(true);
            const a = getDistrict(d);
            if (a) frameArea(boundsOf(a), true);
          }}
          onClose={closeTrip}
        />
      )}
      {timeOpen && time && (
        <TimePanel
          items={timeItems}
          sel={time}
          show={timeShow}
          onSel={setTime}
          onShow={setTimeShow}
          onPick={pickTimeItem}
          onClose={() => setTimeOpen(false)}
          playing={timePlaying}
          onPlay={(on) => {
            if (on) track("time_play", { era: time.era });
            setTimePlaying(on);
          }}
        />
      )}
      {/* Wide screens: the time controls along the bottom, beside the panel (phones: inside the sheet). */}
      {time && !timeline && (
        <div className="pointer-events-none absolute start-4 end-24 bottom-4 z-10 hidden md:block">
          <div className="pointer-events-auto mx-auto max-w-4xl rounded-3xl bg-card p-4 shadow-menu">
            <TimeControls
              items={timeItems}
              sel={time}
              show={timeShow}
              onSel={setTime}
              onShow={setTimeShow}
              onClose={closeTime}
              playing={timePlaying}
              onPlay={(on) => {
                if (on) track("time_play", { era: time.era });
                setTimePlaying(on);
              }}
            />
            {!timeOpen && (
              <button type="button" onClick={() => setTimeOpen(true)} className="mt-2 text-meta font-semibold text-accent hover:underline">
                তালিকা দেখুন →
              </button>
            )}
          </div>
        </div>
      )}
      {collPanel && (
        <CollectionsPanel
          open={coll}
          at={collAt}
          loading={collLoading}
          onPick={openCollection}
          onPlace={stepCollection}
          onBack={closeCollection}
          onClose={() => setCollPanel(false)}
        />
      )}
      {otd && (
        <OnThisDayPanel
          slug={otd.slug}
          onDay={setDayEvents}
          onPick={(e) => openOtd(e.slug, e.lat !== null && e.lng !== null ? { lat: e.lat, lng: e.lng } : null, { md: e.md, step: e.step })}
          onBack={() => openOtd(null)}
          onTimeline={setTimeline}
          onClose={closeOtd}
        />
      )}

      {/* Turned or tilted map: one tap puts it back north-up and flat. */}
      {turned && (
        <button
          type="button"
          onClick={() => mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 500 })}
          aria-label="মানচিত্র সোজা করুন"
          title="মানচিত্র সোজা করুন (উত্তর উপরে)"
          className="absolute start-3 bottom-[calc(6rem+var(--tabbar-h))] z-20 grid size-11 place-items-center rounded-full bg-card text-ink shadow-float transition-colors hover:text-accent md:start-4 md:bottom-28"
        >
          <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
            <path d="M12 3l4 9h-8z" fill="#c0392b" />
            <path d="M12 21l-4-9h8z" fill="currentColor" opacity=".35" />
          </svg>
        </button>
      )}

      {/* First visit only: how to start. */}
      {showTip && !panelOpen && !time && !coll && nearest.length === 0 && (
        <div className="pointer-events-none absolute inset-x-3 bottom-[calc(var(--tabbar-h)+3.5rem)] z-10 flex justify-center md:bottom-8">
          <FirstVisitHint onClose={dismissTip} />
        </div>
      )}

      {/* Zoom (desktop), above the attribution line. */}
      <div className="pointer-events-none absolute end-4 bottom-10 z-10">
        <ZoomButtons onZoom={(by) => (by > 0 ? mapRef.current?.zoomIn() : mapRef.current?.zoomOut())} />
      </div>
      </div>

      {/* Desktop: the right column when nothing else is open. */}
      {!panelOpen && (
        <ExplorePanel
          data={explore}
          onEvent={(e) => openOtd(e.slug, e.lat !== null && e.lng !== null ? { lat: e.lat, lng: e.lng } : null, { md: e.md, step: e.step })}
          onAllDays={() => openOtd(null)}
          onCollection={(slug) => void openCollection(slug)}
          onAllCollections={openCollections}
          onPlace={(slug) => void openPlacePage(slug, "explore")}
        />
      )}
      {tripsList && <TripsList data={explore} onPick={(d) => openTrip(d)} onClose={() => setTripsList(false)} />}

      {/* First visit to the plain map: "what happened on your birthday?" (once per browser). */}
      <BirthdayPopup />

      {/* Phones: the tab bar, while nothing covers the map. */}
      {tabBar && <TabBar section={section} onMap={plainMap} onTime={() => openTime()} onTrips={openTripsList} onCollections={openCollections} onOtd={() => openOtd(null)} lang={mapLang} onLang={chooseLang} />}
    </div>
  );
}
