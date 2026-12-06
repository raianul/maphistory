import { exploreData } from "@/lib/home-data";

/**
 * The map's অন্বেষণ panel and its featured pins: today's events, two chosen collections, the places
 * opened most this week, the featured places, and the districts with a visit plan. Cached briefly.
 */
export async function GET() {
  try {
    return Response.json(await exploreData(), { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Unavailable right now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
