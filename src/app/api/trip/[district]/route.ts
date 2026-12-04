import { friendlyError } from "@/lib/ai/generate";
import { getDistrict } from "@/lib/bd-areas";
import { featureOn } from "@/lib/features";
import { tripData } from "@/lib/trip-ai";

// A district judged for the first time: Gemini with Google Search (up to 2 × 60 s).
export const maxDuration = 150;

/**
 * "ঘুরে দেখুন": a district's places with the AI's judgement for a visit:
 * { district, places: [{ slug, name, label, lat, lng, tier, rank, visit_min, why_bn, thumb? }] }.
 * The route is worked out in the browser (trip-plan.ts).
 */
export async function GET(_req: Request, { params }: RouteContext<"/api/trip/[district]">) {
  const { district } = await params;
  if (!getDistrict(district)) return Response.json({ error: "No such district" }, { status: 404 });
  if (!(await featureOn("trip"))) return Response.json({ error: "Off" }, { status: 404 });
  try {
    const data = await tripData(district);
    return Response.json(data, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600" } });
  } catch (e) {
    console.error(`trip ${district}:`, e);
    return Response.json({ error: friendlyError(e) }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
