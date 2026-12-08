"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MLMap, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { FollowPage } from "@/components/jela/FollowPage";
import { track, withCampaign } from "@/lib/analytics";
import {
  bnCount,
  FILTER_COLOR,
  filterCounts,
  filterParam,
  FILTERS,
  KIND_BN,
  KIND_COLOR,
  MAP1971_PATH,
  MONTHS_1971,
  monthCounts,
  visibleItems,
  type FilterId,
  type Item1971,
} from "@/lib/map1971";
import { loadStyle, lockFlat } from "@/lib/map-style";
import { BD_BOUNDS, MAX_BOUNDS } from "@/lib/region";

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

/**
 * মুক্তিযুদ্ধের মানচিত্র: chips (সব · যুদ্ধ · গণহত্যা · বীরশ্রেষ্ঠ · মুক্ত দিবস) and a month strip
 * above the map, coloured markers, and a story card on tap. A list under the map holds the same
 * stories, for keyboards and screen readers.
 */
export function Map1971({ items, initialFilter, initialMonth }: { items: Item1971[]; initialFilter: FilterId; initialMonth: number | null }) {
  const [filter, setFilter] = useState<FilterId>(initialFilter);
  const [month, setMonth] = useState<number | null>(initialMonth);
  const [selected, setSelected] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const shown = useMemo(() => visibleItems(items, filter, month), [items, filter, month]);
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
      const map = new maplibregl.Map({ container: box.current, style, bounds: BD_BOUNDS, fitBoundsOptions: { padding: 12 }, maxBounds: MAX_BOUNDS, attributionControl: { compact: true } });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      lockFlat(map);
      mapRef.current = map;
      map.on("load", () => {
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
          id: "m1971-selected",
          type: "circle",
          source: SOURCE,
          filter: ["==", ["get", "id"], ""],
          paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 14, "circle-stroke-color": "#1f2328", "circle-stroke-width": 3 },
        });
        const open = (e: MapLayerMouseEvent) => {
          const id = e.features?.[0]?.properties?.id as string | undefined;
          if (id) choose(id, "map");
        };
        map.on("click", "m1971-dots", open);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is made once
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

  function choose(id: string, from: "map" | "list") {
    setSelected(id);
    const it = items.find((i) => i.id === id);
    track("map1971_marker", { slug: it?.slug, kind: it?.kind ?? "none", source: from });
    if (from === "list") {
      // Above the card, which covers the lower part of the map.
      const h = box.current?.clientHeight ?? 0;
      if (it) mapRef.current?.easeTo({ center: [it.lng, it.lat], zoom: Math.max(mapRef.current.getZoom(), 7.5), offset: [0, -h * 0.3], duration: 600 });
      box.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  return (
    <section aria-label="মুক্তিযুদ্ধের মানচিত্র" className="mt-4">
      {/* Chips */}
      <div role="radiogroup" aria-label="কী দেখাবে" className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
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
            className={chip(filter === x.id)}
          >
            {FILTER_COLOR[x.id] && <span aria-hidden className="size-2.5 rounded-full ring-2 ring-white" style={{ background: FILTER_COLOR[x.id]! }} />}
            {x.bn}
            <span className={filter === x.id ? "text-white/80" : "text-muted"}>{bnCount(counts[x.id])}</span>
          </button>
        ))}
      </div>

      {/* Months */}
      <div role="radiogroup" aria-label="মাস" className="-mx-3 mt-2 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none]">
        <button type="button" role="radio" aria-checked={month === null} onClick={() => { update(filter, null); track("map1971_filter", { filter: filterParam(filter) ?? "sob", month: "all" }); }} className={`${chip(month === null)} h-8 px-3`}>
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
            className={`${chip(month === m.month)} h-8 px-3 disabled:opacity-40`}
          >
            {m.bn}
          </button>
        ))}
      </div>

      {/* Map + card */}
      <div className="relative mt-3 overflow-hidden rounded-card border border-line">
        <div ref={box} className="h-[62svh] min-h-[360px] w-full scroll-mt-2 bg-[#eef1f4] md:h-[560px]" aria-label="মানচিত্র" role="region" />
        {!shown.length && ready && (
          <p className="absolute inset-x-3 top-3 rounded-control bg-card/95 px-3 py-2 text-center text-meta shadow-float">এই মাসে এই ধরনের কিছু এখনো যোগ হয়নি।</p>
        )}
        {story && (
          <article
            ref={cardRef}
            tabIndex={-1}
            aria-label={story.title}
            className="absolute inset-x-2 bottom-2 z-10 max-h-[60%] overflow-y-auto rounded-card bg-card p-4 shadow-float outline-none md:inset-x-auto md:right-3 md:bottom-3 md:w-[380px]"
          >
            <button type="button" onClick={() => setSelected(null)} aria-label="বন্ধ করুন" className="absolute top-2 right-2 grid size-9 place-items-center rounded-full text-lead text-muted hover:bg-hover">
              ×
            </button>
            <p className="pr-8 text-micro font-semibold" style={{ color: KIND_COLOR[story.kind ?? "none"] }}>
              {story.kind ? KIND_BN[story.kind] : "মুক্তিযুদ্ধ"}
              {story.date ? ` · ${story.date}` : ""}
              {story.where ? ` · ${story.where}` : ""}
            </p>
            <h2 className="mt-1 pr-8 font-[family-name:var(--font-serif-bn)] text-lead leading-snug font-bold">{story.title}</h2>
            {story.summary && <p className="mt-2 text-body leading-relaxed">{story.summary}</p>}
            {story.story && <p className="mt-2 line-clamp-6 text-meta leading-relaxed text-ink-2">{story.story}</p>}
            {story.sources.length > 0 && (
              <p className="mt-3 text-micro text-muted">
                সূত্র:{" "}
                {story.sources.map((s, i) => (
                  <span key={i}>
                    {i > 0 && " · "}
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                  </span>
                ))}
              </p>
            )}
            {story.ai && <p className="mt-2 text-micro font-semibold text-[#6b5b95]">✦ AI দিয়ে লেখা · ভুল থাকতে পারে</p>}
            {story.href && (
              <a href={story.href} className="mt-3 inline-flex h-10 items-center rounded-full border border-line-strong px-4 text-meta font-semibold hover:bg-hover">
                পুরো গল্প পড়ুন →
              </a>
            )}
            <FollowPage event="map1971_follow" params={{ slug: story.slug, kind: story.kind ?? "none" }} note="১৯৭১-এর আরও গল্প আসছে" />
          </article>
        )}
      </div>

      {/* Share */}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-meta text-muted">
          {bnCount(shown.length)}টি ঘটনা ও স্থান
        </p>
        <button type="button" onClick={share} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#8f2638] px-4 text-meta font-semibold text-white hover:bg-[#7a1f30]">
          {copied ? "লিংক কপি হয়েছে ✓" : "শেয়ার করুন"}
        </button>
      </div>

      {/* The same stories as a list */}
      <h2 className="mt-6 text-lead font-bold">তালিকা</h2>
      <ol className="mt-2 divide-y divide-line rounded-card border border-line bg-card">
        {shown.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => choose(i.id, "list")} className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-hover">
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
  );
}
