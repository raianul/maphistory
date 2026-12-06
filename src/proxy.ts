import { NextResponse, type NextRequest } from "next/server";
import { ensureSlug, findStory } from "@/lib/db";
import { MAP_PATH } from "@/lib/links";

/** Query keys that carry map state: a link to "/" with any of them was a link to the map (see the matcher). */
export const MAP_KEYS = ["place", "at", "event", "day", "collection", "era", "year", "decade", "month", "on", "step"];

/**
 * Old links:
 *   - places (/?place=<name>&at=<lat>,<lng>[&kind=…], or the same on /map) move permanently (308) to
 *     the place's own page, /place/<slug>, keeping campaign tags (utm_*). A place with no saved
 *     story yet (or if the lookup fails) opens on the map as before.
 *   - the map used to be the home page: "/" with map state (?event=, ?collection=, ?era=…) moves to
 *     /map with the same query.
 * Runs only for such links.
 */
export async function proxy(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const onHome = req.nextUrl.pathname === "/";
  const toMap = () => {
    const to = req.nextUrl.clone();
    to.pathname = MAP_PATH;
    return NextResponse.redirect(to, 308);
  };
  const name = p.get("place")?.trim();
  const at = p.get("at")?.split(",").map(Number);
  if (!name || at?.length !== 2 || !at.every(Number.isFinite)) return onHome ? toMap() : NextResponse.next();
  try {
    const story = await findStory({ name, lat: at[0], lng: at[1], kind: p.get("kind") ?? undefined });
    if (!story || story.status === "hidden") return onHome ? toMap() : NextResponse.next();
    const slug = story.slug ?? (await ensureSlug(story.id));
    const to = new URL(`/place/${slug}`, req.url);
    for (const [k, v] of p) if (/^utm_/i.test(k)) to.searchParams.set(k, v);
    return NextResponse.redirect(to, 308);
  } catch (e) {
    console.error("old place link:", e);
    return onHome ? toMap() : NextResponse.next();
  }
}

export const config = {
  matcher: [
    // Written out: the matcher must be a literal (read at build time). Keep in step with MAP_KEYS.
    { source: "/", has: [{ type: "query", key: "place" }] },
    { source: "/", has: [{ type: "query", key: "at" }] },
    { source: "/", has: [{ type: "query", key: "event" }] },
    { source: "/", has: [{ type: "query", key: "day" }] },
    { source: "/", has: [{ type: "query", key: "collection" }] },
    { source: "/", has: [{ type: "query", key: "era" }] },
    { source: "/", has: [{ type: "query", key: "year" }] },
    { source: "/", has: [{ type: "query", key: "decade" }] },
    { source: "/", has: [{ type: "query", key: "month" }] },
    { source: "/", has: [{ type: "query", key: "on" }] },
    { source: "/", has: [{ type: "query", key: "step" }] },
    { source: "/map", has: [{ type: "query", key: "place" }, { type: "query", key: "at" }] },
  ],
};
