/**
 * "Draft with AI" for a collection: from its title, Gemini (with Google Search) suggests the
 * English title, a short Bangla intro and 5–10 real places in a sensible order, each with a line on
 * why it belongs. The answer is untrusted: every place is then looked up on OpenStreetMap (its real
 * location, inside Bangladesh) and matched against the stories already saved. Nothing is saved
 * here. Server-side only.
 */
import { z } from "zod";
import { askGemini, extractJson } from "./research/discover";
import { db } from "./db";
import { searchPlaces, type GeoResult } from "./geocode";
import { inRegion } from "./region";

export type DraftPlace = {
  name_bn: string;
  name_en: string;
  note_bn: string;
  lat: number;
  lng: number;
  /** What OpenStreetMap says it is (e.g. "amenity=place_of_worship"); empty when the AI's own location was used. */
  kind: string;
  /** No OpenStreetMap match: the AI's own coordinates (check the pin). */
  approximate: boolean;
  /** Already saved on the site: that story. */
  story_id: string | null;
  /** The saved story's name, when it is one. */
  label?: string;
  /** The saved story already has a pin on the public map. */
  pinned?: boolean;
};

export type CollectionDraft = {
  title_en: string;
  intro_bn: string;
  places: DraftPlace[];
  /** Suggestions that couldn't be placed on the map (name and why). */
  dropped: { name: string; reason: string }[];
};

const RawPlace = z.object({
  name_bn: z.string().trim().min(1).max(120),
  name_en: z.string().trim().max(160).catch(""),
  note_bn: z.string().trim().max(300).catch(""),
  lat: z.number().optional().catch(undefined),
  lng: z.number().optional().catch(undefined),
});
const RawDraft = z.object({
  title_en: z.string().trim().max(120).catch(""),
  intro_bn: z.string().trim().max(1200).catch(""),
  places: z.array(z.unknown()).max(15).catch([]),
});

export function draftPrompt(title_bn: string, title_en?: string): string {
  return `You are a careful historian of Bangladesh and a travel writer, making a themed collection of places for "Place & Past", a Bangla map of the history of places in Bangladesh.

The collection's title: "${title_bn}"${title_en ? ` (English: "${title_en}")` : ""}

Using Google Search, choose 5 to 10 REAL places in Bangladesh that fit this title. Rules:
1. Each must be a physical place a person can visit and find on a map (a building, monument, site, park, street, river ghat…), not an event or a person. It must be inside present-day Bangladesh.
2. Only places that really exist and that you found on a reliable page (Wikipedia, Banglapedia, government, university, major newspaper). Never invent a place.
3. Put them in a sensible order: a walking or travel route when they are close together, otherwise by date.
4. name_en: the place's usual English name, as on Wikipedia or OpenStreetMap (it will be searched on OpenStreetMap). name_bn: its usual Bangla name.
5. note_bn: one short Bangla sentence (at most 20 words) on why this place belongs in this collection.
6. lat and lng: your best estimate of its location, in decimal degrees.
7. title_en: a short English title for the collection (keep the one given, if any). intro_bn: one or two clear, modern Bangla sentences introducing the collection.

Reply with ONLY this JSON, nothing else:
{"title_en":"...","intro_bn":"...","places":[{"name_bn":"...","name_en":"...","note_bn":"...","lat":23.7,"lng":90.4}]}`;
}

/** Bangla names compared without spaces, dashes and the hasant/nukta variants that differ by typing. */
const same = (a: string, b: string) => {
  const n = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\s\-–—.,'’()]/g, "");
  return !!a && !!b && (n(a) === n(b) || n(a).includes(n(b)) || n(b).includes(n(a)));
};

const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const dLat = (a.lat - b.lat) * 111;
  const dLng = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
};

/** How long the map searches may take in all, after the AI has answered (the routes allow 300s). */
const LOOKUP_BUDGET_MS = 90_000;
/** Each Gemini call (Google Search included) may take this long; the fallback model gets as long again. */
const ASK_TIMEOUT_MS = 60_000;
const ask = (prompt: string) => askGemini(prompt, { timeoutMs: ASK_TIMEOUT_MS });

/**
 * Map results that only share the place's name: a bus stop, shop, road or office called "Nilgiri" is
 * not the hill. Skipped, so the place itself (or the AI's spot, marked approximate) is used.
 */
const NAMESAKE = /^(highway|shop|public_transport|office|craft|route)=|^railway=(?!station)|^amenity=(bus_station|parking|fuel|restaurant|cafe|fast_food|bank|atm|pharmacy)$/;

/** The place's real location: an OpenStreetMap result near the AI's guess (or the best match). */
async function locate(p: z.infer<typeof RawPlace>, search: typeof searchPlaces): Promise<GeoResult | undefined> {
  const guess = p.lat !== undefined && p.lng !== undefined && inRegion(p.lat, p.lng) ? { lat: p.lat, lng: p.lng } : undefined;
  for (const q of [p.name_en, p.name_bn].filter(Boolean)) {
    const results = ((await search(q)) ?? []).filter((r) => !NAMESAKE.test(r.kind));
    if (!results.length) continue;
    if (!guess) return results[0];
    const near = results.map((r) => ({ r, d: km(r, guess) })).sort((a, b) => a.d - b.d)[0];
    // A same-named place elsewhere in the country is a different place.
    if (near.d <= 5) return near.r;
  }
  return undefined;
}

/** A story already saved for this place: same name nearby, or anything right on the spot. */
async function savedStory(p: { name_bn: string; name_en: string; lat: number; lng: number }): Promise<{ id: string; label: string; pinned: boolean } | undefined> {
  const r = 0.006; // about 600 m
  const { data, error } = await db()
    .from("stories")
    .select("id,name_bn,name_en,lat,lng,status,show_on_map,label:story->>name_bn")
    .gte("lat", p.lat - r)
    .lte("lat", p.lat + r)
    .gte("lng", p.lng - r)
    .lte("lng", p.lng + r)
    .neq("status", "hidden")
    .limit(50);
  if (error) throw new Error(`Database: ${error.message}`);
  type Row = { id: string; name_bn: string; name_en: string | null; lat: number; lng: number; label: string | null; show_on_map: boolean | null };
  const rows = ((data ?? []) as Row[]).map((s) => ({ ...s, d: km(s, p) })).sort((a, b) => a.d - b.d);
  const hit =
    rows.find((s) => same(s.name_bn, p.name_bn) || same(s.label ?? "", p.name_bn) || same(s.name_en ?? "", p.name_en)) ??
    rows.find((s) => s.d <= 0.12);
  return hit ? { id: hit.id, label: hit.label?.trim() || hit.name_bn, pinned: !!hit.show_on_map } : undefined;
}

export async function draftCollection(
  title_bn: string,
  title_en?: string,
  deps: { ask?: (prompt: string) => Promise<string>; search?: typeof searchPlaces } = {},
): Promise<CollectionDraft> {
  const text = await (deps.ask ?? ask)(draftPrompt(title_bn, title_en));
  const parsed = RawDraft.safeParse(extractJson(text));
  if (!parsed.success) throw new Error("Could not read the AI's answer. Try again.");
  const { places, dropped } = await resolvePlaces(parsed.data.places, deps.search ?? searchPlaces);
  return { title_en: parsed.data.title_en || title_en || "", intro_bn: parsed.data.intro_bn, places, dropped };
}

/**
 * The AI's suggested places, checked: each located on OpenStreetMap (inside Bangladesh; else the
 * AI's own spot, marked approximate), the same spot only once, and matched to a saved story.
 */
export async function resolvePlaces(
  items: unknown[],
  search: typeof searchPlaces,
  opts: { deadline?: number; parallel?: number } = {},
): Promise<{ places: DraftPlace[]; dropped: { name: string; reason: string }[] }> {
  const raw = items.flatMap((item) => {
    const p = RawPlace.safeParse(item);
    return p.success ? [p.data] : [];
  });
  // A few map searches side by side (Nominatim still gets one a second, see geocode.ts). Past the
  // deadline a place is not searched, or its search is let go: it keeps the AI's spot, marked approximate.
  const deadline = opts.deadline ?? Date.now() + LOOKUP_BUDGET_MS;
  const found: (GeoResult | undefined)[] = new Array(raw.length);
  let next = 0;
  const worker = async () => {
    while (next < raw.length) {
      const i = next++;
      const left = deadline - Date.now();
      if (left <= 0) continue;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<undefined>((r) => (timer = setTimeout(() => r(undefined), left)));
      found[i] = await Promise.race([locate(raw[i], search).catch(() => undefined), late]);
      clearTimeout(timer);
    }
  };
  await Promise.all(Array.from({ length: Math.min(opts.parallel ?? 3, raw.length) }, worker));

  const kept: Omit<DraftPlace, "story_id" | "label" | "pinned">[] = [];
  const dropped: { name: string; reason: string }[] = [];
  raw.forEach((p, i) => {
    const ai = p.lat !== undefined && p.lng !== undefined && inRegion(p.lat, p.lng) ? { lat: p.lat, lng: p.lng } : undefined;
    const at = found[i] ?? ai;
    if (!at) {
      dropped.push({ name: p.name_bn, reason: "not found on the map in Bangladesh" });
      return;
    }
    // The same place twice (two names for one spot): keep the first.
    if (kept.some((q) => km(q, at) < 0.05)) return;
    kept.push({ name_bn: p.name_bn, name_en: p.name_en, note_bn: p.note_bn, lat: at.lat, lng: at.lng, kind: found[i]?.kind ?? "", approximate: !found[i] });
  });
  const places = await Promise.all(
    kept.map(async (base): Promise<DraftPlace> => {
      const saved = await savedStory(base).catch(() => undefined);
      return { ...base, story_id: saved?.id ?? null, ...(saved ? { label: saved.label, pinned: saved.pinned } : {}) };
    }),
  );
  return { places, dropped };
}

/** "Suggest places with AI" for an area: the prompt (same answer shape as a collection's places). */
export function areaPrompt(area: string): string {
  return `You are a careful historian of Bangladesh, choosing places for "Place & Past", a Bangla map of the history of places in Bangladesh.

The area: "${area}" (in Bangladesh).

Using Google Search, list up to 12 REAL places in or right around this area that have real historical or cultural meaning: old buildings and monuments, mosques, temples and churches of historical note, forts and palaces, zamindar houses, historic schools, colleges, universities and hospitals, memorials and sites of 1952 or 1971, museums, historic markets, ghats, parks or institutions. Rules:
1. Each must be a physical place a person can visit, inside present-day Bangladesh, and really exist (found on Wikipedia, Banglapedia, a government, university or major newspaper page). Never invent one.
2. Leave out ordinary places with no history to tell (shops, restaurants, banks, offices, new buildings).
3. name_en: its usual English name, as on Wikipedia or OpenStreetMap (it will be searched on OpenStreetMap). name_bn: its usual Bangla name.
4. note_bn: one short Bangla sentence (at most 20 words) on what makes it historically meaningful.
5. lat and lng: your best estimate of its location, in decimal degrees.
6. Most important first.

Reply with ONLY this JSON, nothing else:
{"places":[{"name_bn":"...","name_en":"...","note_bn":"...","lat":23.7,"lng":90.4}]}`;
}

/**
 * "Suggest with AI → Places to visit": the area's famous natural landmarks (hills, lakes,
 * waterfalls, beaches…), which the historical list leaves out but visitors go for. Each still gets
 * its story (its name, its people, its past) like any place. Same answer shape as areaPrompt.
 */
export function naturePrompt(area: string): string {
  return `You are a careful geographer and travel writer of Bangladesh, choosing places for "Place & Past", a Bangla map where every place has a story.

The area: "${area}" (in Bangladesh).

Using Google Search, list up to 12 REAL, well-known natural landmarks in or right around this area that visitors go to see: hills and peaks, lakes, waterfalls, rivers and river spots, beaches, islands, forests, haors and wetlands, tea gardens, viewpoints. Rules:
1. Each must be a named physical place a person can visit, inside present-day Bangladesh, and really exist (found on Wikipedia, Banglapedia, a government or Bangladesh Parjatan page, or a major newspaper). Never invent one.
2. Leave out hotels, resorts, restaurants, amusement parks and anything built only for tourists, and places that are only historical buildings (those are listed separately).
3. name_en: its usual English name, as on Wikipedia or OpenStreetMap (it will be searched on OpenStreetMap). name_bn: its usual Bangla name.
4. note_bn: one short Bangla sentence (at most 20 words) on what it is and what makes it special.
5. lat and lng: your best estimate of its location, in decimal degrees.
6. Most visited first.

Reply with ONLY this JSON, nothing else:
{"places":[{"name_bn":"...","name_en":"...","note_bn":"...","lat":22.2,"lng":92.2}]}`;
}

/** What "Suggest with AI" looks for: places of historical meaning, or natural landmarks people visit. */
export type SuggestMode = "history" | "nature";

/** The area's meaningful places (or its natural landmarks), checked (see resolvePlaces). Nothing is saved here. */
export async function suggestPlaces(
  area: string,
  deps: { ask?: (prompt: string) => Promise<string>; search?: typeof searchPlaces } = {},
  mode: SuggestMode = "history",
): Promise<{ places: DraftPlace[]; dropped: { name: string; reason: string }[] }> {
  const text = await (deps.ask ?? ask)(mode === "nature" ? naturePrompt(area) : areaPrompt(area));
  const parsed = z.object({ places: z.array(z.unknown()).max(20).catch([]) }).safeParse(extractJson(text));
  if (!parsed.success) throw new Error("Could not read the AI's answer. Try again.");
  return resolvePlaces(parsed.data.places, deps.search ?? searchPlaces);
}
