import { requireAdmin } from "@/lib/admin-auth";
import { getDistrict } from "@/lib/bd-areas";
import { mapOpenDistricts, setMapOpenDistricts } from "@/lib/jela/db";

/*
 * Admin → Settings → History map: open areas.
 *   GET                                  → { districts: [slug, …] | null }   (null = all open)
 *   PUT { districts: [slug, …] | "all" } → the same, after saving
 */
const noStore = { "Cache-Control": "no-store" };

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  return Response.json({ districts: await mapOpenDistricts() }, { headers: noStore });
}

export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const d = ((await req.json().catch(() => null)) as { districts?: unknown } | null)?.districts;
  if (d !== "all" && !(Array.isArray(d) && d.every((s) => typeof s === "string" && getDistrict(s)))) return Response.json({ error: 'Expected { districts: [slug, …] | "all" }' }, { status: 400 });
  try {
    await setMapOpenDistricts(d === "all" ? null : [...new Set(d as string[])], admin.email ?? admin.userId);
    return Response.json({ districts: await mapOpenDistricts() }, { headers: noStore });
  } catch (e) {
    console.error(e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
