import { districtAt } from "@/lib/bd-area-shapes";

/**
 * "আমার কাছাকাছি": the district a point is in, for the picker. The location is used for this answer
 * only: never stored or logged.
 *   GET ?lat=23.46&lng=91.18 → { district: "cumilla" | null }
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const lat = Number(u.searchParams.get("lat"));
  const lng = Number(u.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return Response.json({ error: "Bad request" }, { status: 400 });
  return Response.json({ district: districtAt(lat, lng) ?? null }, { headers: { "Cache-Control": "no-store" } });
}
