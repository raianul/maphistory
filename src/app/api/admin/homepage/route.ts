import { requireAdmin } from "@/lib/admin-auth";
import { homeAdminData, saveHomeSettings, setHomeFeatured } from "@/lib/home-data";
import { normalizeHome } from "@/lib/home-page";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

/** Admin → হোম পেজ: the choices, and what can be chosen. */
export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  try {
    return json(await homeAdminData());
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
}

/**
 * Saves the choices: { settings: { mode, sections, collections, districts, days } }, or features a place:
 * { featured: { id, on } }. Answers with the fresh data.
 */
export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as { settings?: unknown; featured?: { id?: unknown; on?: unknown } } | null;
  try {
    if (body?.featured) {
      const { id, on } = body.featured;
      if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id) || typeof on !== "boolean") return json({ error: "Expected { featured: { id, on } }" }, 400);
      await setHomeFeatured(id, on);
    } else if (body?.settings && typeof body.settings === "object") {
      await saveHomeSettings(normalizeHome(body.settings), admin.email ?? admin.userId);
    } else {
      return json({ error: "Expected { settings } or { featured }" }, 400);
    }
    return json(await homeAdminData());
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message }, 500);
  }
}
