import { areaCounts } from "@/lib/pin-areas";

/** How many places each division and district has: { divisions: { slug: n }, districts: { slug: n } }. */
export async function GET() {
  try {
    return Response.json(await areaCounts(), { headers: { "Cache-Control": "public, max-age=600, s-maxage=600, stale-while-revalidate=86400" } });
  } catch (e) {
    console.error(e);
    return Response.json({ divisions: {}, districts: {} }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
