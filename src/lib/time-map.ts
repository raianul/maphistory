/**
 * Everything "সময়ের মানচিত্র" (the time map) shows: the places on the map, each at the year its
 * history begins (its first period), and the published events, each at its year. Read once and
 * cached for ten minutes (event changes clear it at once). Only names, years and positions: a few
 * tens of KB, loaded only by visitors who open the time map. Server-side only.
 */
import { unstable_cache } from "next/cache";
import { db } from "./db";
import { EVENTS_CACHE_TAG } from "./events/cache";
import { periodStart } from "./format";
import { getPlaces } from "./places";
import { inRegion } from "./region";
import type { TimeItem } from "./time-eras";

const PAGE = 1000;

async function placeItems(): Promise<TimeItem[]> {
  type Row = { slug: string | null; name_bn: string; lat: number; lng: number; label: string | null; y0: string | null; p0: string | null };
  const rows: Row[] = [];
  // Only the first period's start (a place's periods are in order): never the whole story.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from("stories")
      .select("slug,name_bn,lat,lng,label:story->>name_bn,y0:story->periods->0->>start_year,p0:story->periods->0->>period")
      .eq("show_on_map", true)
      .neq("status", "hidden")
      .not("slug", "is", null)
      .range(from, from + PAGE - 1);
    if (error) {
      // Before the show_on_map migration: no places.
      if (error.code === "42703" || error.code === "PGRST204") return [];
      throw new Error(`Database: ${error.message}`);
    }
    rows.push(...((data ?? []) as unknown as Row[]));
    if ((data ?? []).length < PAGE) break;
  }
  const items: TimeItem[] = [];
  for (const r of rows) {
    const y = r.y0 !== null && /^-?\d+$/.test(r.y0) ? Number(r.y0) : periodStart({ period: r.p0 ?? undefined } as Parameters<typeof periodStart>[0]);
    if (!r.slug || !Number.isFinite(y) || y > 2100 || !inRegion(r.lat, r.lng)) continue;
    items.push({ kind: "place", slug: r.slug, name: r.label?.trim() || r.name_bn, year: y, lat: r.lat, lng: r.lng });
  }
  // The hand-written places, at the year they were built.
  for (const p of getPlaces()) {
    if (p.status !== "published" || items.some((i) => i.slug === p.slug)) continue;
    items.push({ kind: "place", slug: p.slug, name: p.name.bn, year: p.built.start, lat: p.location.lat, lng: p.location.lng });
  }
  return items;
}

async function eventItems(): Promise<TimeItem[]> {
  const { data, error } = await db()
    .from("historical_events")
    .select("slug,title,event_year,event_month,date_label,lat,lng")
    .eq("status", "published")
    .not("event_year", "is", null)
    .limit(5000);
  if (error) throw new Error(`Database: ${error.message}`);
  type Row = { slug: string; title: string; event_year: number; event_month: number | null; date_label: string | null; lat: number | null; lng: number | null };
  return ((data ?? []) as Row[])
    .filter((e) => e.lat !== null && e.lng !== null && inRegion(e.lat, e.lng))
    .map((e) => ({ kind: "event" as const, slug: e.slug, name: e.title, year: e.event_year, lat: e.lat!, lng: e.lng!, ...(e.date_label ? { date: e.date_label } : {}), ...(e.event_month ? { month: e.event_month } : {}) }));
}

async function load(): Promise<TimeItem[]> {
  const [places, events] = await Promise.all([placeItems(), eventItems()]);
  return [...places, ...events].sort((a, b) => a.year - b.year);
}

export const timeItems = unstable_cache(load, ["time-map-v2"], { tags: [EVENTS_CACHE_TAG], revalidate: 600 });
