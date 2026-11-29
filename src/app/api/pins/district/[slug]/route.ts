import { getDistrict } from "@/lib/bd-areas";
import { districtAt } from "@/lib/bd-area-shapes";
import { listMapPins } from "@/lib/db";
import { fillMissingAreas } from "@/lib/place-area";

/** Every pin in one district (/api/pins/district/gazipur), for the map once that district is chosen. Cached like the squares. */
export async function GET(_req: Request, { params }: RouteContext<"/api/pins/district/[slug]">) {
  const { slug } = await params;
  const d = getDistrict(slug);
  if (!d) return Response.json({ error: "No such district" }, { status: 404 });
  const [west, south, east, north] = d.bbox;
  try {
    // Each place knows its district (places without one get it first). Before that migration (-1):
    // the pins in the district's box, a little past it (a pin a few hundred metres off the
    // simplified coast still belongs here), tested against its shape.
    const pins =
      (await fillMissingAreas()) >= 0
        ? await listMapPins({ district: slug }, 2000)
        : (await listMapPins({ west: west - 0.05, south: south - 0.05, east: east + 0.05, north: north + 0.05 }, 2000)).filter((p) => districtAt(p.lat, p.lng) === slug);
    return Response.json({ district: slug, pins }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=600" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Pins are unavailable right now." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
