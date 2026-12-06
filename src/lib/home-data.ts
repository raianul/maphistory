/**
 * The home page's data (and the map's অন্বেষণ panel): counts, today's events, the chosen
 * collections and districts, upcoming events, the newest video, the hero's featured places.
 * Server-side only (the secret key, via db()). Each part degrades on its own: a missing table or
 * column (a migration not run yet) falls back to a default, it never breaks the page.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { publishedCollections, type CollectionCard } from "./collections";
import { db } from "./db";
import { getDistrict } from "./bd-areas";
import { dayLabel } from "./events/days";
import { eventDays, eventsOnDay, type OnThisDay, type PublicEventCard } from "./events/public";
import { todayInDhaka } from "./events/schema";
import { DEFAULT_HOME, HOME_LIMITS, nextEventDays, normalizeHome, pickInOrder, rankDistricts, type HomeSettings } from "./home-page";
import { getPlaces } from "./places";
import { judgedDistricts, savedTripData } from "./trip-ai";

export const HOME_CACHE_TAG = "home-page";
const SETTINGS_TABLE = "home_settings";
const SETTINGS_KEY = "home";
const missing = (code?: string) => code === "42P01" || code === "PGRST205" || code === "42703" || code === "PGRST204";

// ── The admin's choices ──────────────────────────────────────────────────────────────────

/** The stored choices (the defaults when there are none, or before the migration). */
export async function loadHomeSettings(): Promise<{ settings: HomeSettings; ready: boolean; updated_at?: string; updated_by?: string | null }> {
  const { data, error } = await db().from(SETTINGS_TABLE).select("value,updated_at,updated_by").eq("key", SETTINGS_KEY).maybeSingle();
  if (error) {
    if (!missing(error.code)) console.error("home settings:", error.message);
    return { settings: DEFAULT_HOME, ready: !missing(error.code) };
  }
  return { settings: normalizeHome(data?.value), ready: true, ...(data ? { updated_at: data.updated_at as string, updated_by: data.updated_by as string | null } : {}) };
}

export async function saveHomeSettings(settings: HomeSettings, by?: string): Promise<void> {
  const value = normalizeHome(settings);
  const { error } = await db().from(SETTINGS_TABLE).upsert({ key: SETTINGS_KEY, value, updated_at: new Date().toISOString(), updated_by: by ?? null });
  if (error) {
    if (missing(error.code)) throw new Error("The home_settings table doesn't exist yet: run supabase/migrations/20261207000000_home_page.sql in Supabase.");
    throw new Error(`Database: ${error.message}`);
  }
  revalidateTag(HOME_CACHE_TAG, { expire: 0 });
}

/** "হোম পেজে দেখান" on a place (stories.home_featured). */
export async function setHomeFeatured(storyId: string, on: boolean): Promise<void> {
  const { error } = await db().from("stories").update({ home_featured: on }).eq("id", storyId);
  if (error) {
    if (missing(error.code)) throw new Error("The home_featured column doesn't exist yet: run supabase/migrations/20261207000000_home_page.sql in Supabase.");
    throw new Error(`Database: ${error.message}`);
  }
  revalidateTag(HOME_CACHE_TAG, { expire: 0 });
}

// ── Places on the map ────────────────────────────────────────────────────────────────────

/** A place on the map, as the home page and the explore panel use it. */
export type HomePin = { id: string; slug: string; label: string; lat: number; lng: number; district: string | null; views: number; featured: boolean };

/** Every place pinned on the map (not hidden), most opened first. */
async function mapPlaces(): Promise<HomePin[]> {
  const cols = "id,slug,name_bn,lat,lng,district,views,label:story->>name_bn";
  const q = (c: string) => db().from("stories").select(c).eq("show_on_map", true).neq("status", "hidden").not("slug", "is", null).order("views", { ascending: false }).limit(5000);
  let r = await q(`${cols},home_featured`);
  if (r.error && missing(r.error.code)) r = await q(cols);
  if (r.error && missing(r.error.code)) r = await q("id,slug,name_bn,lat,lng,views,label:story->>name_bn");
  if (r.error) throw new Error(`Database: ${r.error.message}`);
  type Row = { id: string; slug: string; name_bn: string; lat: number; lng: number; district?: string | null; views: number; label: string | null; home_featured?: boolean };
  return ((r.data ?? []) as unknown as Row[]).map((x) => ({
    id: x.id,
    slug: x.slug,
    label: x.label?.trim() || x.name_bn,
    lat: x.lat,
    lng: x.lng,
    district: x.district ?? null,
    views: x.views ?? 0,
    featured: !!x.home_featured,
  }));
}

/** The hero's pins: the places the admin featured, else the most opened ones. */
export function heroPins(all: HomePin[], max: number = HOME_LIMITS.heroPins): HomePin[] {
  const chosen = all.filter((p) => p.featured);
  if (chosen.length) return chosen.slice(0, max);
  // The default spreads over the country: at most two pins within ~30 km of each other (Dhaka would take them all).
  const picked: HomePin[] = [];
  for (const p of all) {
    if (picked.length >= max) break;
    if (picked.filter((q) => Math.hypot(q.lat - p.lat, q.lng - p.lng) < 0.3).length < 2) picked.push(p);
  }
  return picked;
}

// ── Events ───────────────────────────────────────────────────────────────────────────────

const md = (m: number, d: number) => `${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Upcoming events after today: each with its day, at most `max`. */
async function upcomingEvents(max: number): Promise<(PublicEventCard & { day: string })[]> {
  const t = todayInDhaka();
  const days = nextEventDays(await eventDays(), md(t.month, t.day), max);
  const out: (PublicEventCard & { day: string })[] = [];
  for (const day of days) {
    const [m, d] = day.split("-").map(Number);
    const r = await eventsOnDay(m, d, t.year);
    for (const e of r.events) if (out.length < max && !out.some((x) => x.slug === e.slug)) out.push({ ...e, day: dayLabel(day) });
  }
  return out;
}

// ── Videos ───────────────────────────────────────────────────────────────────────────────

export type HomeVideo = { title: string; url: string; thumb: string | null; place: { slug: string; name: string } | null };

async function latestVideos(max: number): Promise<HomeVideo[]> {
  const { data, error } = await db()
    .from("place_videos")
    .select("video_title,video_url,provider_video_id,thumbnail_url,published_at,created_at,stories(slug,name_bn,status)")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(max + 5);
  if (error) {
    if (!missing(error.code)) console.error("home video:", error.message);
    return [];
  }
  const out: HomeVideo[] = [];
  type S = { slug: string | null; name_bn: string; status: string };
  type Row = { video_title: string; video_url: string; provider_video_id: string; thumbnail_url: string | null; stories: S | S[] | null };
  for (const v of (data ?? []) as unknown as Row[]) {
    const s = Array.isArray(v.stories) ? v.stories[0] : v.stories;
    if (s?.status === "hidden" || out.some((x) => x.url === v.video_url)) continue;
    out.push({
      title: v.video_title,
      url: v.video_url,
      thumb: v.thumbnail_url ?? `https://i.ytimg.com/vi/${v.provider_video_id}/hqdefault.jpg`,
      place: s?.slug ? { slug: s.slug, name: s.name_bn } : null,
    });
    if (out.length >= max) break;
  }
  return out;
}

async function videoCount(): Promise<number> {
  const { count, error } = await db().from("place_videos").select("id", { count: "exact", head: true });
  return error ? 0 : (count ?? 0);
}

// ── Opens this week ──────────────────────────────────────────────────────────────────────

/** Opens per story in the last 7 days (null before the daily-opens migration). */
async function weekViews(): Promise<Map<string, number> | null> {
  const t = todayInDhaka();
  const from = new Date(Date.UTC(t.year, t.month - 1, t.day) - 6 * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await db().from("story_views_daily").select("story_id,views").gte("day", from).limit(50_000);
  if (error) return null;
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.story_id as string, (m.get(r.story_id as string) ?? 0) + (r.views as number));
  return m;
}

// ── The home page ────────────────────────────────────────────────────────────────────────

export type HomeTrip = {
  district: string;
  name: string;
  must: string[];
  later: string[];
};

export type HomeData = {
  settings: HomeSettings;
  counts: { places: number; districts: number; videos: number };
  today: OnThisDay | null;
  collections: CollectionCard[];
  /** The districts for ঘুরে দেখুন (slug and Bangla name), and the first one's plan. */
  districts: { slug: string; name: string }[];
  trip: HomeTrip | null;
  upcoming: (PublicEventCard & { day: string })[];
  /** The latest videos, newest first (up to 3). */
  videos: HomeVideo[];
  pins: HomePin[];
};

const safe = <T>(p: Promise<T>, fallback: T, what: string): Promise<T> =>
  p.catch((e) => {
    console.error(`home ${what}:`, (e as Error).message);
    return fallback;
  });

async function load(): Promise<HomeData> {
  const t = todayInDhaka();
  const [{ settings }, places, videos, today, collections, judged, upcoming, latest] = await Promise.all([
    safe(loadHomeSettings(), { settings: DEFAULT_HOME, ready: false }, "settings"),
    safe(mapPlaces(), [] as HomePin[], "places"),
    safe(videoCount(), 0, "videos"),
    safe(eventsOnDay(t.month, t.day, t.year), null, "today"),
    safe(publishedCollections(), [] as CollectionCard[], "collections"),
    safe(judgedDistricts(), [] as string[], "trips"),
    safe(upcomingEvents(7), [], "events"),
    safe(latestVideos(3), [] as HomeVideo[], "video"),
  ]);
  const curated = getPlaces().filter((p) => p.status === "published").length;
  const withPlan = new Set(judged.filter((d) => getDistrict(d)));
  const ranked = rankDistricts(places, withPlan);
  const districtSlugs = (settings.districts?.filter((d) => getDistrict(d)) ?? ranked).slice(0, HOME_LIMITS.districts);
  const first = districtSlugs[0];
  const plan = first ? await safe(savedTripData(first), null, "trip") : null;
  const label = (slug: string) => plan?.places.find((p) => p.slug === slug)?.label ?? slug;
  const byRank = plan ? [...plan.places].sort((a, b) => a.rank - b.rank) : [];
  return {
    settings,
    counts: { places: places.length + curated, districts: new Set(places.map((p) => p.district).filter(Boolean)).size || 64, videos },
    today,
    collections: pickInOrder(collections, settings.collections, HOME_LIMITS.collections),
    districts: districtSlugs.map((slug) => ({ slug, name: getDistrict(slug)!.name_bn })),
    trip: first
      ? {
          district: first,
          name: getDistrict(first)!.name_bn,
          must: byRank.filter((p) => p.tier === "must").slice(0, 3).map((p) => label(p.slug)),
          later: byRank.filter((p) => p.tier !== "must").slice(0, 3).map((p) => label(p.slug)),
        }
      : null,
    // Not the ones আজকের দিনে already shows (on a day with none, that is the next day's).
    upcoming: upcoming.filter((e) => !today?.events.slice(0, 3).some((x) => x.slug === e.slug)).slice(0, 4),
    videos: latest,
    pins: heroPins(places),
  };
}

/** Everything the home page shows (cached for 10 minutes; dropped when the admin changes it). */
export function homeData(): Promise<HomeData> {
  return unstable_cache(load, ["home-data-v3"], { tags: [HOME_CACHE_TAG], revalidate: 600 })();
}

// ── The map's অন্বেষণ panel ───────────────────────────────────────────────────────────────

export type ExploreData = {
  today: OnThisDay | null;
  collections: CollectionCard[];
  /** Most opened this week (all time before the daily-opens migration). */
  popular: { slug: string; label: string; views: number; district: string | null }[];
  /** The places featured at country zoom. */
  pins: { slug: string; label: string; lat: number; lng: number }[];
  /** Districts with a visit plan (ঘুরে দেখুন), the admin's choice first, then the most opened. */
  trips: { slug: string; name: string }[];
};

async function loadExplore(): Promise<ExploreData> {
  const t = todayInDhaka();
  const [{ settings }, places, today, collections, week, judged] = await Promise.all([
    safe(loadHomeSettings(), { settings: DEFAULT_HOME, ready: false }, "settings"),
    safe(mapPlaces(), [] as HomePin[], "places"),
    safe(eventsOnDay(t.month, t.day, t.year), null, "today"),
    safe(publishedCollections(), [] as CollectionCard[], "collections"),
    safe(weekViews(), null, "week"),
    safe(judgedDistricts(), [] as string[], "trips"),
  ]);
  const withPlan = new Set(judged.filter((d) => getDistrict(d)));
  const chosen = (settings.districts ?? []).filter((d) => withPlan.has(d));
  const trips = [...new Set([...chosen, ...rankDistricts(places, withPlan)])].map((slug) => ({ slug, name: getDistrict(slug)!.name_bn }));
  const popular = places
    .map((p) => ({ slug: p.slug, label: p.label, district: p.district, views: week ? (week.get(p.id) ?? 0) : p.views }))
    .filter((p) => p.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);
  return {
    today,
    collections: pickInOrder(collections, settings.collections, 2),
    popular,
    pins: heroPins(places).map(({ slug, label, lat, lng }) => ({ slug, label, lat, lng })),
    trips,
  };
}

export function exploreData(): Promise<ExploreData> {
  return unstable_cache(loadExplore, ["explore-data-v2"], { tags: [HOME_CACHE_TAG], revalidate: 600 })();
}

// ── Admin → হোম পেজ ──────────────────────────────────────────────────────────────────────

export type HomeAdminData = {
  settings: HomeSettings;
  /** Whether the choices can be saved (the home_page migration has been run). */
  ready: boolean;
  /** Whether places can be featured (stories.home_featured exists). */
  featuredReady: boolean;
  updated_at?: string;
  updated_by?: string | null;
  /** Every published collection, in its own order. */
  collections: { slug: string; title_bn: string; count: number }[];
  /** Districts that have a visit plan, most opened first. */
  districts: { slug: string; name: string }[];
  /** Places on the map, most opened first, with whether each is featured. */
  places: { id: string; slug: string; label: string; district: string | null; views: number; featured: boolean }[];
  /** What the home page shows when nothing is chosen. */
  defaults: { districts: string[]; pins: string[] };
};

/** Everything the admin's হোম পেজ section needs (read now, not from the cache). */
export async function homeAdminData(): Promise<HomeAdminData> {
  const [saved, places, collections, judged, featuredCheck] = await Promise.all([
    loadHomeSettings(),
    mapPlaces(),
    publishedCollections().catch(() => [] as CollectionCard[]),
    judgedDistricts().catch(() => [] as string[]),
    db().from("stories").select("home_featured", { head: true, count: "exact" }).limit(1),
  ]);
  const withPlan = new Set(judged.filter((d) => getDistrict(d)));
  const ranked = rankDistricts(places, withPlan);
  return {
    settings: saved.settings,
    ready: saved.ready,
    featuredReady: !featuredCheck.error,
    ...(saved.updated_at ? { updated_at: saved.updated_at, updated_by: saved.updated_by ?? null } : {}),
    collections: collections.map((c) => ({ slug: c.slug, title_bn: c.title_bn, count: c.count })),
    districts: ranked.map((slug) => ({ slug, name: getDistrict(slug)!.name_bn })),
    places: places.map(({ id, slug, label, district, views, featured }) => ({ id, slug, label, district, views, featured })),
    defaults: { districts: ranked.slice(0, HOME_LIMITS.districts), pins: heroPins(places.map((p) => ({ ...p, featured: false }))).map((p) => p.slug) },
  };
}
