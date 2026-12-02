import { timeItems } from "@/lib/time-map";

/** The time map's places and events: { items: [{ kind, slug, name, year, lat, lng, date? }] }, oldest first. */
export async function GET() {
  try {
    return Response.json({ items: await timeItems() }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400" } });
  } catch (e) {
    console.error("time map:", e);
    return Response.json({ items: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
