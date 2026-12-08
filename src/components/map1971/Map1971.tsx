"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";
import type { GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useRouter } from "next/navigation";
import { FollowPage } from "@/components/jela/FollowPage";
import { FollowBar, MapRail, type RailItem } from "@/components/MapRail";
import { ZoomButtons } from "@/components/MapShell";
import { track, withCampaign } from "@/lib/analytics";
import {
  bnCount,
  FILTER_COLOR,
  filterCounts,
  filterParam,
  FILTERS,
  KIND_BN,
  KIND_COLOR,
  listSections,
  MAP1971_PATH,
  MONTHS_1971,
  monthCounts,
  visibleItems,
  type FilterId,
  type Item1971,
} from "@/lib/map1971";
import { addBangladeshFrame, lockToBangladesh } from "@/lib/bd-frame";
import { loadStyle, lockFlat } from "@/lib/map-style";
import { BANGLADESH_ONLY, BD_BOUNDS, BD_MIN_ZOOM, MAX_BOUNDS } from "@/lib/region";

const SOURCE = "m1971";

/** The markers' GeoJSON: one point per story, plus its extra pins (same id, same colour). */
function features(items: Item1971[]) {
  return {
    type: "FeatureCollection" as const,
    features: items.flatMap((i) =>
      [{ lat: i.lat, lng: i.lng }, ...i.extra].map((p, n) => ({
        type: "Feature" as const,
        properties: { id: i.id, color: KIND_COLOR[i.kind ?? "none"], main: n === 0 ? 1 : 0 },
        geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
      })),
    ),
  };
}

/** The address for a chip and month (shared links open on them). */
function pathFor(f: FilterId, month: number | null): string {
  const q = new URLSearchParams();
  const p = filterParam(f);
  if (p) q.set("f", p);
  if (month) q.set("m", String(month));
  const s = q.toString();
  return `${MAP1971_PATH}${s ? `?${s}` : ""}`;
}

/** Wide screens (Tailwind md, as /map): the rail, the map and the panel; the story in the list's place. */
const WIDE = "(min-width: 768px)";

/** The rail's items lead to /map (and its panels) or to the আজকের দিনে page. */
const RAIL_HREF: Record<RailItem, string> = {
  map: "/map",
  collections: "/map?view=collections",
  time: "/map?view=time",
  trips: "/map?view=trips",
  otd: "/on-this-day",
};

function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/**
 * মুক্তিযুদ্ধের মানচিত্র: chips (সব · যুদ্ধ · গণহত্যা · বীরশ্রেষ্ঠ · মুক্ত দিবস) and a month strip,
 * coloured markers, and the same stories as a list (by month, then the memorials).
 * Phones: everything in one column under the site header, the story as a card over the map.
 * Wide screens: the /map frame: its left rail, the map, and the panel docked on the right (title,
 * chips, list or story, follow bar).
 */
export function Map1971({ items, initialFilter, initialMonth, children }: { items: Item1971[]; initialFilter: FilterId; initialMonth: number | null; children?: ReactNode }) {
  const [filter, setFilter] = useState<FilterId>(initialFilter);
  const [month, setMonth] = useState<number | null>(initialMonth);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const wide = useWide();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Where the list was scrolled when a story replaced it (wide screens), to come back to.
  const listScroll = useRef<number | null>(null);
  // The map's click handler is made once: it calls the latest choose().
  const chooseRef = useRef<(id: string, from: "map" | "list") => void>(() => {});
  useEffect(() => {
    chooseRef.current = choose;
  });

  const shown = useMemo(() => visibleItems(items, filter, month), [items, filter, month]);
  const sections = useMemo(() => listSections(shown), [shown]);
  const counts = useMemo(() => filterCounts(items, month), [items, month]);
  const perMonth = useMemo(() => monthCounts(items, filter), [items, filter]);
  const story = selected ? items.find((i) => i.id === selected) : undefined;

  // Opened (once).
  useEffect(() => {
    track("map1971_open", { filter: filterParam(initialFilter) ?? "sob", month: initialMonth ?? undefined });
  }, [initialFilter, initialMonth]);

  // The map, once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [maplibregl, style] = await Promise.all([import("maplibre-gl"), loadStyle("bn")]);
      if (cancelled || !box.current) return;
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
      const map = new maplibregl.Map({
        container: box.current,
        style,
        bounds: BD_BOUNDS,
        fitBoundsOptions: { padding: 12 },
        // Bangladesh only, as /map: the map stays over Bangladesh and can't zoom out past it.
        minZoom: BANGLADESH_ONLY ? BD_MIN_ZOOM : undefined,
        maxBounds: MAX_BOUNDS,
        renderWorldCopies: !BANGLADESH_ONLY,
        attributionControl: { compact: true },
        // In a scrolling page the wheel scrolls the page; on wide screens the map fills the window and the wheel zooms.
        scrollZoom: window.matchMedia(WIDE).matches,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      lockFlat(map);
      mapRef.current = map;
      map.on("load", () => {
        if (BANGLADESH_ONLY) {
          addBangladeshFrame(map);
          lockToBangladesh(map);
          let t: ReturnType<typeof setTimeout> | undefined;
          map.on("resize", () => {
            clearTimeout(t);
            t = setTimeout(() => lockToBangladesh(map), 150);
          });
        }
        map.addSource(SOURCE, { type: "geojson", data: features([]) });
        map.addLayer({
          id: "m1971-dots",
          type: "circle",
          source: SOURCE,
          paint: {
            "circle-color": ["get", "color"],
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["case", ["==", ["get", "main"], 1], 6.5, 5], 10, 10],
            "circle-stroke-color": "#ffffff",
            "circle-stroke-width": 2,
          },
        });
        map.addLayer({
          id: "m1971-hover",
          type: "circle",
          source: SOURCE,
          filter: ["==", ["get", "id"], ""],
          paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 13, "circle-stroke-color": ["get", "color"], "circle-stroke-width": 3, "circle-stroke-opacity": 0.75 },
        });
        map.addLayer({
          id: "m1971-selected",
          type: "circle",
          source: SOURCE,
          filter: ["==", ["get", "id"], ""],
          paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 14, "circle-stroke-color": "#1f2328", "circle-stroke-width": 3 },
        });
        map.on("click", "m1971-dots", (e: MapLayerMouseEvent) => {
          const id = e.features?.[0]?.properties?.id as string | undefined;
          if (id) chooseRef.current(id, "map");
        });
        map.on("mouseenter", "m1971-dots", () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", "m1971-dots", () => (map.getCanvas().style.cursor = ""));
        setReady(true);
      });
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Markers follow the chip and month.
  useEffect(() => {
    if (!ready) return;
    (mapRef.current?.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(features(shown));
  }, [ready, shown]);

  useEffect(() => {
    if (!ready) return;
    mapRef.current?.setFilter("m1971-selected", ["==", ["get", "id"], selected ?? ""]);
  }, [ready, selected]);

  useEffect(() => {
    if (!ready) return;
    mapRef.current?.setFilter("m1971-hover", ["==", ["get", "id"], hovered ?? ""]);
  }, [ready, hovered]);

  // The wheel zooms only where the map isn't inside a scrolling page.
  useEffect(() => {
    const z = mapRef.current?.scrollZoom;
    if (!ready || !z) return;
    if (wide) z.enable();
    else z.disable();
  }, [ready, wide]);

  // Back to the list (wide screens): where it was.
  useEffect(() => {
    if (!wide || selected || listScroll.current === null) return;
    if (panelRef.current) panelRef.current.scrollTop = listScroll.current;
    listScroll.current = null;
  }, [wide, selected]);

  function choose(id: string, from: "map" | "list") {
    const it = items.find((i) => i.id === id);
    track("map1971_marker", { slug: it?.slug, kind: it?.kind ?? "none", source: from });
    const map = mapRef.current;
    if (wide) {
      // The story takes the list's place in the panel; the map flies to its pin.
      if (!selected && panelRef.current) listScroll.current = panelRef.current.scrollTop;
      setSelected(id);
      setHovered(null);
      if (it && map) map.easeTo({ center: [it.lng, it.lat], zoom: Math.max(map.getZoom(), 7.5), duration: 700 });
      requestAnimationFrame(() => panelRef.current?.scrollTo({ top: 0 }));
    } else {
      setSelected(id);
      if (from === "list") {
        // Above the card, which covers the lower part of the map.
        const h = box.current?.clientHeight ?? 0;
        if (it && map) map.easeTo({ center: [it.lng, it.lat], zoom: Math.max(map.getZoom(), 7.5), offset: [0, -h * 0.3], duration: 600 });
        box.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    setTimeout(() => cardRef.current?.focus({ preventScroll: true }), 50);
  }
  function update(f: FilterId, m: number | null) {
    setFilter(f);
    setMonth(m);
    if (selected && !visibleItems(items, f, m).some((i) => i.id === selected)) setSelected(null);
    window.history.replaceState(null, "", withCampaign(pathFor(f, m)));
  }

  async function share() {
    const url = `${window.location.origin}${pathFor(filter, month)}`;
    const title = "মুক্তিযুদ্ধের মানচিত্র ১৯৭১";
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url });
        track("map1971_share", { method: "share_sheet", filter: filterParam(filter) ?? "sob" });
      } catch {
        /* closed */
      }
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    track("map1971_share", { method: "copy_link", filter: filterParam(filter) ?? "sob" });
  }

  const chip = (active: boolean) =>
    `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-meta transition-colors focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:outline-none ${
      active ? "border-ink bg-ink font-semibold text-white" : "border-line-strong bg-card text-ink-2 hover:bg-hover"
    }`;
  // Phones: one scrolling row. Wide screens: the chips wrap inside the panel.
  const chipRow = "-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0";

  const countAndShare = (cls: string) => (
    <div className={`items-center justify-between gap-3 ${cls}`}>
      <p className="text-meta text-muted">{bnCount(shown.length)}টি ঘটনা ও স্থান</p>
      <button type="button" onClick={share} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#8f2638] px-4 md:h-9 text-meta font-semibold text-white hover:bg-[#7a1f30]">
        {copied ? "লিংক কপি হয়েছে ✓" : "শেয়ার করুন"}
      </button>
    </div>
  );

  const close = () => setSelected(null);

  return (
    <section
      aria-label="মুক্তিযুদ্ধের মানচিত্র"
      className="mx-auto flex w-full max-w-3xl flex-col px-3 pt-4 pb-8 md:m-0 md:block md:h-dvh md:max-w-none md:overflow-hidden md:p-0"
    >
      {/* Wide screens: /map's rail on the left. */}
      <MapRail active={null} onPick={(id) => router.push(RAIL_HREF[id])} />

      {/* Phones: these parts sit in the page's column (with the map between them). Wide screens: the panel docked on the right. */}
      <aside className="contents md:fixed md:inset-y-0 md:end-0 md:z-10 md:flex md:w-[var(--panel-w)] md:flex-col md:bg-paper md:shadow-[var(--panel-shadow)]">
        <div className="order-1 md:shrink-0 md:border-b md:border-line md:px-6 md:pt-6 md:pb-3">
          {children}

          {/* Chips */}
          <div role="radiogroup" aria-label="কী দেখাবে" className={`mt-4 ${chipRow} md:gap-1.5`}>
            {FILTERS.map((x) => (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={filter === x.id}
                onClick={() => {
                  update(x.id, month);
                  track("map1971_filter", { filter: x.param ?? "sob", month: month ?? undefined });
                }}
                className={`${chip(filter === x.id)} md:h-8 md:px-3`}
              >
                {FILTER_COLOR[x.id] && <span aria-hidden className="size-2.5 rounded-full ring-2 ring-white" style={{ background: FILTER_COLOR[x.id]! }} />}
                {x.bn}
                <span className={filter === x.id ? "text-white/80" : "text-muted"}>{bnCount(counts[x.id])}</span>
              </button>
            ))}
          </div>

          {/* Months */}
          <div role="radiogroup" aria-label="মাস" className={`mt-2 ${chipRow} gap-1.5`}>
            <button
              type="button"
              role="radio"
              aria-checked={month === null}
              onClick={() => {
                update(filter, null);
                track("map1971_filter", { filter: filterParam(filter) ?? "sob", month: "all" });
              }}
              className={`${chip(month === null)} h-8 px-3 md:h-7 md:px-2.5 md:text-micro`}
            >
              সব মাস
            </button>
            {MONTHS_1971.map((m) => (
              <button
                key={m.month}
                type="button"
                role="radio"
                aria-checked={month === m.month}
                disabled={!perMonth[m.month]}
                onClick={() => {
                  update(filter, m.month);
                  track("map1971_filter", { filter: filterParam(filter) ?? "sob", month: m.month });
                }}
                className={`${chip(month === m.month)} h-8 px-3 disabled:opacity-40 md:h-7 md:px-2.5 md:text-micro`}
              >
                {m.bn}
              </button>
            ))}
          </div>

          {countAndShare("mt-2.5 hidden md:flex")}
        </div>

        {/* The list (on wide screens the story takes its place) */}
        <div ref={panelRef} className="order-4 md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain">
          {wide && story ? (
            <StoryCard story={story} panel onClose={close} cardRef={cardRef} />
          ) : (
            <div className="mt-6 md:mt-0 md:pb-4">
              <h2 className="text-lead font-bold md:sr-only">তালিকা</h2>
              {!shown.length && <p className="mt-2 text-meta text-muted md:px-6 md:py-4">এই মাসে এই ধরনের কিছু এখনো যোগ হয়নি।</p>}
              {sections.map((sec) => (
                <section key={sec.id} aria-labelledby={`l1971-${sec.id}`}>
                  <h3
                    id={`l1971-${sec.id}`}
                    className="mt-4 mb-1.5 flex items-baseline gap-2 text-meta font-semibold text-ink-2 md:sticky md:top-0 md:z-[1] md:m-0 md:border-b md:border-line md:bg-paper/95 md:px-6 md:py-2 md:backdrop-blur"
                  >
                    {sec.title}
                    <span className="font-normal text-muted">{bnCount(sec.items.length)}</span>
                  </h3>
                  <ol className="divide-y divide-line rounded-card border border-line bg-card md:rounded-none md:border-0 md:bg-transparent">
                    {sec.items.map((i) => (
                      <li key={i.id}>
                        <button
                          type="button"
                          onClick={() => choose(i.id, "list")}
                          onMouseEnter={() => setHovered(i.id)}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered(i.id)}
                          onBlur={() => setHovered(null)}
                          className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-hover focus-visible:bg-hover focus-visible:outline-none md:px-6"
                        >
                          <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[i.kind ?? "none"] }} />
                          <span className="min-w-0">
                            <span className="block text-body leading-snug">{i.title}</span>
                            <span className="block text-micro text-muted">{[i.date, i.where].filter(Boolean).join(" · ") || (i.kind ? KIND_BN[i.kind] : "")}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Wide screens, with the list: /map's follow bar (a story has its own follow button). */}
        {wide && !story && (
          <div className="order-5 shrink-0">
            <FollowBar />
          </div>
        )}
      </aside>

      {/* Map (+ the story card on phones). Wide screens: between the rail and the panel, the full height. */}
      <div className="relative order-2 mt-3 overflow-hidden rounded-card border border-line md:fixed md:inset-y-0 md:start-[var(--rail-w)] md:end-[var(--panel-w)] md:mt-0 md:rounded-none md:border-0 md:[&_.maplibregl-ctrl-top-right]:hidden">
        <div ref={box} className="h-[62svh] min-h-[360px] w-full scroll-mt-2 bg-[var(--map-ground)] md:h-full md:min-h-0" aria-label="মানচিত্র" role="region" />
        {!shown.length && ready && (
          <p className="absolute inset-x-3 top-3 rounded-control bg-card/95 px-3 py-2 text-center text-meta shadow-float md:inset-x-auto md:top-4 md:left-1/2 md:-translate-x-1/2">এই মাসে এই ধরনের কিছু এখনো যোগ হয়নি।</p>
        )}
        <div className="pointer-events-none absolute end-4 bottom-10 hidden md:block">
          <ZoomButtons onZoom={(by) => (by > 0 ? mapRef.current?.zoomIn() : mapRef.current?.zoomOut())} />
        </div>
        {!wide && story && <StoryCard story={story} onClose={close} cardRef={cardRef} />}
      </div>

      {/* Share (phones; on wide screens it sits in the panel) */}
      {countAndShare("order-3 mt-3 flex md:hidden")}
    </section>
  );
}

/** A story: over the map on phones, in the side panel on wide screens. */
function StoryCard({ story, panel = false, onClose, cardRef }: { story: Item1971; panel?: boolean; onClose: () => void; cardRef: Ref<HTMLElement> }) {
  return (
    <article
      ref={cardRef}
      tabIndex={-1}
      aria-label={story.title}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className={
        panel
          ? "relative px-6 pt-3 pb-6 outline-none"
          : "absolute inset-x-2 bottom-2 z-10 max-h-[60%] overflow-y-auto rounded-card bg-card p-4 shadow-float outline-none md:inset-x-auto md:right-3 md:bottom-3 md:w-[380px]"
      }
    >
      {panel ? (
        <button type="button" onClick={onClose} className="-ms-3 mb-2 inline-flex h-9 items-center rounded-full px-3 text-meta font-semibold text-ink-2 hover:bg-hover">
          ← তালিকায় ফিরুন
        </button>
      ) : (
        <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="absolute top-2 right-2 grid size-9 place-items-center rounded-full text-lead text-muted hover:bg-hover">
          ×
        </button>
      )}
      <p className={`text-micro font-semibold ${panel ? "" : "pr-8"}`} style={{ color: KIND_COLOR[story.kind ?? "none"] }}>
        {story.kind ? KIND_BN[story.kind] : "মুক্তিযুদ্ধ"}
        {story.where ? ` · ${story.where}` : ""}
      </p>
      <h2 className={`mt-1 leading-snug font-bold ${panel ? "text-display tracking-tight" : "pr-8 font-[family-name:var(--font-serif-bn)] text-lead"}`}>{story.title}</h2>
      {story.date && <p className="mt-1 text-meta font-semibold text-ink-2">{story.date}</p>}
      {story.summary && <p className="mt-2 text-body leading-relaxed">{story.summary}</p>}
      {story.story && <p className={`mt-2 text-meta leading-relaxed text-ink-2 ${panel ? "" : "line-clamp-6"}`}>{story.story}</p>}
      {story.sources.length > 0 ? (
        <div className="mt-3 text-micro text-muted">
          <p className="font-semibold text-ink-2">সূত্র</p>
          <ul className="mt-1 grid gap-1">
            {story.sources.map((s, i) => (
              <li key={i}>
                {s.url ? (
                  <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
                    {s.title}
                  </a>
                ) : (
                  s.title
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        story.ai && <p className="mt-3 text-micro text-muted">সূত্র: AI মডেলের নিজস্ব জ্ঞান; বাইরের কোনো সূত্র মিলিয়ে দেখা হয়নি।</p>
      )}
      {story.ai && <p className="mt-2 text-micro font-semibold text-[#6b5b95]">✦ AI দিয়ে লেখা · ভুল থাকতে পারে</p>}
      {story.href && (
        <a href={story.href} className="mt-3 inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-meta font-semibold hover:bg-hover">
          পুরো গল্প পড়ুন →
        </a>
      )}
      <FollowPage event="map1971_follow" params={{ slug: story.slug, kind: story.kind ?? "none" }} note="১৯৭১-এর আরও গল্প আসছে" />
    </article>
  );
}
