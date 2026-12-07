import { getDistrict } from "@/lib/bd-areas";
import { districtPlaces } from "@/lib/jela/db";
import { jelaCard } from "@/lib/og/jela-card";

/** A district's "আমার জেলা" invitation card (the link preview of /jela/<slug>), 1200×630 or ?format=post. */
export async function GET(req: Request, { params }: RouteContext<"/og/jela/district/[slug]">) {
  const { slug: raw } = await params;
  const slug = raw.replace(/\.(png|jpg)$/, "");
  if (!getDistrict(slug)) return new Response("Not found", { status: 404 });
  const pins = await districtPlaces(slug, 40);
  const format = new URL(req.url).searchParams.get("format") === "post" ? "post" : "link";
  return jelaCard({ district: slug, nickname: null, items: null, pins, format });
}
