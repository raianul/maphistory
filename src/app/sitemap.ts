import type { MetadataRoute } from "next";
import { areaPath, DISTRICTS, DIVISIONS, tripPath } from "@/lib/bd-areas";
import { dayPath, eventPath } from "@/lib/events/days";
import { eventPages } from "@/lib/events/public";
import { featureOn } from "@/lib/features";
import { judgedDistricts } from "@/lib/trip-ai";
import { publishedCollections } from "@/lib/collections";
import { listPlacePages } from "@/lib/db";
import { getPlaces, SITE } from "@/lib/places";

// Rebuilt at most hourly, so new pinned places show up without a deploy.
export const revalidate = 3600;

/**
 * Every page search engines should know: home, the map, About, Privacy, the 8 divisions and 64 districts,
 * the published hand-written places, the collections and the places pinned on the map. Unpinned AI places have pages too, but those are noindex.
 * Also the published events, the days of the year that have events (and the year's page), and the
 * districts whose visit plan has been made.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const curated = getPlaces().filter((p) => p.status === "published");
  const curatedSlugs = new Set(getPlaces().map((p) => p.slug));
  const stories = (await listPlacePages().catch(() => [])).filter((s) => s.show_on_map && !curatedSlugs.has(s.slug));
  const [collections, events, trips, jela, map, map1971] = await Promise.all([publishedCollections().catch(() => []), eventPages().catch(() => []), judgedDistricts().catch(() => []), featureOn("jela"), featureOn("map"), featureOn("map1971")]);
  const days = [...new Set(events.flatMap((e) => e.days))].sort();
  const newest = stories.reduce((max, s) => (s.updated_at > max ? s.updated_at : max), "");
  return [
    { url: SITE.url, ...(newest ? { lastModified: new Date(newest) } : {}), changeFrequency: "daily", priority: 1 },
    ...(map ? [{ url: `${SITE.url}/map`, changeFrequency: "daily" as const, priority: 0.9 }] : []),
    ...(map1971 ? [{ url: `${SITE.url}/1971`, changeFrequency: "daily" as const, priority: 0.9 }] : []),
    { url: `${SITE.url}/about`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE.url}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    ...DIVISIONS.map((d) => ({ url: `${SITE.url}${areaPath("division", d.slug)}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...DISTRICTS.map((d) => ({ url: `${SITE.url}${areaPath("district", d.slug)}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...(jela ? [{ url: `${SITE.url}/buli`, changeFrequency: "daily" as const, priority: 0.8 }, ...DISTRICTS.map((d) => ({ url: `${SITE.url}/jela/${d.slug}`, changeFrequency: "daily" as const, priority: 0.6 }))] : []),
    ...collections.map((c) => ({ url: `${SITE.url}/collection/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...curated.map((p) => ({ url: `${SITE.url}/place/${p.slug}`, changeFrequency: "monthly" as const, priority: p.tier === "featured" ? 0.9 : 0.7 })),
    ...stories.map((s) => ({ url: `${SITE.url}/place/${s.slug}`, lastModified: new Date(s.updated_at), changeFrequency: "monthly" as const, priority: 0.7 })),
    ...trips.map((d) => ({ url: `${SITE.url}${tripPath(d)}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...(days.length ? [{ url: `${SITE.url}/on-this-day`, changeFrequency: "daily" as const, priority: 0.8 }] : []),
    ...days.map((d) => ({ url: `${SITE.url}${dayPath(d)}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...events.map((e) => ({ url: `${SITE.url}${eventPath(e.slug)}`, lastModified: new Date(e.updated_at), changeFrequency: "monthly" as const, priority: 0.7 })),
  ];
}
