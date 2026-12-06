import { requireAdmin } from "@/lib/admin-auth";
import { friendlyError } from "@/lib/ai/generate";
import { suggestPlaces } from "@/lib/collection-draft";

// Gemini with Google Search (up to 2 × 60s), then map searches side by side, cut off in time (see resolvePlaces).
export const maxDuration = 300;

/**
 * "Suggest places with AI" for an area: { area, mode?: "history" | "nature" } → { places, dropped }.
 * "nature" looks for natural landmarks people visit (hills, lakes, waterfalls…) instead of places of
 * historical meaning. Each place is located and matched to saved stories (with whether it is already
 * pinned). Saves nothing.
 */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof Response) return admin;
  const body = (await req.json().catch(() => null)) as { area?: unknown; mode?: unknown } | null;
  const area = typeof body?.area === "string" ? body.area.trim().slice(0, 100) : "";
  if (area.length < 2) return Response.json({ error: "Write an area first" }, { status: 400 });
  const mode = body?.mode === "nature" ? "nature" : "history";
  try {
    return Response.json(await suggestPlaces(area, {}, mode));
  } catch (e) {
    console.error(e);
    return Response.json({ error: friendlyError(e) }, { status: 502 });
  }
}
