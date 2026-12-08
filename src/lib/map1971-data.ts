/**
 * What the /1971 map shows: the published 1971 events (with their sources) and the 1971 places of
 * the time map (stories whose history begins in 1971, and the hand-written places built then).
 * Read through Next's server cache (cleared at once by any event change). Server-side only.
 *
 * On a developer's computer only, MAP1971_FIXTURE=<path to all-events.json> also shows the drafts
 * of that file (never on Vercel: the variable is ignored there), so the page can be checked before
 * anything is imported.
 */
import { readFileSync } from "node:fs";
import { unstable_cache } from "next/cache";
import { getDistrict } from "./bd-areas";
import { db } from "./db";
import { EVENTS_CACHE_TAG } from "./events/cache";
import type { ExtraPinT, MapKind } from "./events/schema";
import { periodStart } from "./format";
import { clipStory, date1971, guessEventKind, isWarPlace, isWarPlaceAnyYear, placeKind, type Item1971 } from "./map1971";
import { toImportRows } from "./map1971-import";
import { getPlaces } from "./places";
import { inRegion } from "./region";

const YEAR = 1971;
const missingColumn = (code?: string) => code === "42703" || code === "PGRST204";

type EventRow = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  narrative: string | null;
  event_year: number;
  event_month: number | null;
  event_day: number | null;
  date_label: string | null;
  place_name: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  ai_assisted: boolean;
  map_kind?: MapKind | null;
  extra_pins?: ExtraPinT[] | null;
  sources?: { title: string; url: string | null }[];
};

/** A 1971 event as a marker's story (published: links to its page; a draft preview: no link). */
export function eventItem(e: EventRow, published = true): Item1971 | null {
  if (e.lat === null || e.lng === null || !inRegion(e.lat, e.lng)) return null;
  const extra = (e.extra_pins ?? []).filter((p) => inRegion(p.lat, p.lng));
  return {
    id: `e:${e.slug}`,
    type: "event",
    slug: e.slug,
    title: e.title,
    kind: e.map_kind ?? guessEventKind(e.title, e.slug),
    lat: e.lat,
    lng: e.lng,
    extra,
    month: e.event_month,
    order: (e.event_month ?? 0) * 100 + (e.event_day ?? 0),
    date: date1971(e),
    where: e.city || e.place_name,
    summary: e.summary,
    story: clipStory(e.narrative),
    sources: (e.sources ?? []).slice(0, 4),
    ai: e.ai_assisted,
    href: published ? `/event/${e.slug}` : null,
  };
}

const EVENT_COLUMNS = "id,slug,title,summary,narrative,event_year,event_month,event_day,date_label,place_name,city,lat,lng,ai_assisted";

async function eventRows(): Promise<EventRow[]> {
  const q = (cols: string) => db().from("historical_events").select(cols).eq("status", "published").eq("event_year", YEAR).limit(1000);
  let { data, error } = await q(`${EVENT_COLUMNS},map_kind,extra_pins`);
  // Before the map_1971 migration: every kind guessed from the title.
  if (error && missingColumn(error.code)) ({ data, error } = await q(EVENT_COLUMNS));
  if (error) throw new Error(`Database: ${error.message}`);
  const rows = (data ?? []) as unknown as EventRow[];
  if (!rows.length) return rows;
  const { data: src, error: e2 } = await db()
    .from("historical_event_sources")
    .select("event_id,title,url")
    .in("event_id", rows.map((r) => r.id))
    .order("position")
    .order("created_at");
  if (e2) throw new Error(`Database: ${e2.message}`);
  const byEvent = new Map<string, { title: string; url: string | null }[]>();
  for (const s of src ?? []) byEvent.set(s.event_id, [...(byEvent.get(s.event_id) ?? []), { title: s.title, url: s.url }]);
  return rows.map((r) => ({ ...r, sources: byEvent.get(r.id) ?? [] }));
}

async function placeItems(): Promise<Item1971[]> {
  type Row = {
    slug: string;
    name_bn: string;
    lat: number;
    lng: number;
    status: string;
    district: string | null;
    label: string | null;
    what: string | null;
    summary: string | null;
    y0: string | null;
    p0: string | null;
    sources: { title: string; url?: string }[] | null;
  };
  const { data, error } = await db()
    .from("stories")
    .select("slug,name_bn,lat,lng,status,district,label:story->>name_bn,what:story->>kind_bn,summary:story->>summary_bn,y0:story->periods->0->>start_year,p0:story->periods->0->>period,sources:story->sources")
    .eq("show_on_map", true)
    .neq("status", "hidden")
    .not("slug", "is", null)
    .limit(5000);
  if (error) {
    if (missingColumn(error.code)) return [];
    throw new Error(`Database: ${error.message}`);
  }
  const items: Item1971[] = [];
  for (const r of (data ?? []) as unknown as Row[]) {
    // The same rule as the time map: the year its history begins.
    const y = r.y0 !== null && /^-?\d+$/.test(r.y0) ? Number(r.y0) : periodStart({ period: r.p0 ?? undefined } as Parameters<typeof periodStart>[0]);
    if ((y !== YEAR && !isWarPlaceAnyYear(r.slug)) || !inRegion(r.lat, r.lng) || !isWarPlace(r.slug)) continue;
    const name = r.label?.trim() || r.name_bn;
    items.push({
      id: `p:${r.slug}`,
      type: "place",
      slug: r.slug,
      title: name,
      kind: placeKind(r.slug, name, r.what ?? ""),
      lat: r.lat,
      lng: r.lng,
      extra: [],
      month: null,
      order: 0,
      date: null,
      where: getDistrict(r.district)?.name_bn ?? null,
      summary: r.summary,
      story: null,
      sources: (r.sources ?? []).filter((s) => s.title).slice(0, 4).map((s) => ({ title: s.title, url: s.url ?? null })),
      ai: r.status !== "verified",
      href: `/place/${r.slug}`,
    });
  }
  for (const p of getPlaces()) {
    if (p.status !== "published" || p.built.start !== YEAR || !isWarPlace(p.slug) || items.some((i) => i.slug === p.slug)) continue;
    items.push({
      id: `p:${p.slug}`,
      type: "place",
      slug: p.slug,
      title: p.name.bn,
      kind: placeKind(p.slug, p.name.bn),
      lat: p.location.lat,
      lng: p.location.lng,
      extra: [],
      month: null,
      order: 0,
      date: null,
      where: p.city.bn,
      summary: p.summary.bn,
      story: null,
      sources: p.sources.slice(0, 4).map((s) => ({ title: s.title, url: s.url })),
      ai: false,
      href: `/place/${p.slug}`,
    });
  }
  return items;
}

async function load(): Promise<Item1971[]> {
  const [events, places] = await Promise.all([eventRows(), placeItems()]);
  return [...events.map((e) => eventItem(e)).filter((i): i is Item1971 => i !== null), ...places].sort((a, b) => a.order - b.order);
}

const cached = unstable_cache(load, ["map-1971-v1"], { tags: [EVENTS_CACHE_TAG], revalidate: 600 });

/** Whether the developer's preview is on (it also opens the page with the switch off). Never on Vercel. */
export const map1971Preview = () => !!process.env.MAP1971_FIXTURE && !process.env.VERCEL;

/** The developer's preview: the file's drafts. */
function fixtureItems(): Item1971[] {
  const path = process.env.MAP1971_FIXTURE;
  if (!path || !map1971Preview()) return [];
  return toImportRows(JSON.parse(readFileSync(path, "utf8")))
    .map(({ event, sources }) =>
      eventItem(
        {
          ...event,
          id: event.slug,
          event_year: event.event_year!,
          summary: event.summary ?? null,
          narrative: event.narrative ?? null,
          event_month: event.event_month ?? null,
          event_day: event.event_day ?? null,
          date_label: event.date_label ?? null,
          place_name: event.place_name ?? null,
          city: event.city ?? null,
          lat: event.lat ?? null,
          lng: event.lng ?? null,
          sources: sources.map((s) => ({ title: s.title, url: s.url ?? null })),
        },
        false,
      ),
    )
    .filter((i): i is Item1971 => i !== null);
}

/** Every marker's story, by date (places first: they have none). */
export async function map1971Items(): Promise<Item1971[]> {
  const live = await cached();
  const preview = fixtureItems().filter((f) => !live.some((i) => i.id === f.id));
  return preview.length ? [...live, ...preview].sort((a, b) => a.order - b.order) : live;
}
