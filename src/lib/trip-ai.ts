/**
 * "ঘুরে দেখুন" on the server: a district's places on the map, each with the AI's judgement for a
 * visit (trip-plan.ts turns that into a route). Gemini judges a district once; the answer is saved
 * in district_trips and reused until the district's places change (then judged again on the next
 * request). Nobody fills anything in. Server-side only.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { getDistrict } from "./bd-areas";
import { districtAt } from "./bd-area-shapes";
import { db, smallPicture } from "./db";
import { fillMissingAreas } from "./place-area";
import { askGemini, extractJson } from "./research/discover";
import type { Tier, TripData, TripPlace } from "./trip-plan";

/** At most this many places are judged (the most opened first); the rest count as "extra time". */
const MAX_JUDGED = 60;
const ASK_TIMEOUT_MS = 60_000;

type PlaceRow = {
  slug: string;
  name_bn: string;
  lat: number;
  lng: number;
  kind: string | null;
  label: string | null;
  kind_bn: string | null;
  era: string | null;
  summary: string | null;
  photo: string | null;
};

const COLUMNS = "slug,name_bn,lat,lng,kind,label:story->>name_bn,kind_bn:story->>kind_bn,era:story->>era_label_bn,summary:story->>summary_bn,photo:image->>src";

/** The district's places on the public map, the most opened first. */
async function districtPlaces(slug: string): Promise<PlaceRow[]> {
  const d = getDistrict(slug)!;
  const base = () => db().from("stories").select(COLUMNS).eq("show_on_map", true).neq("status", "hidden").not("slug", "is", null).order("views", { ascending: false }).limit(500);
  // Each place knows its district (see place-area.ts); before that migration, the district's box tested against its shape.
  if ((await fillMissingAreas()) >= 0) {
    const { data, error } = await base().eq("district", slug);
    if (error) throw new Error(`Database: ${error.message}`);
    return (data ?? []) as unknown as PlaceRow[];
  }
  const [west, south, east, north] = d.bbox;
  const { data, error } = await base().gte("lat", south - 0.05).lte("lat", north + 0.05).gte("lng", west - 0.05).lte("lng", east + 0.05);
  if (error) throw new Error(`Database: ${error.message}`);
  return ((data ?? []) as unknown as PlaceRow[]).filter((r) => districtAt(r.lat, r.lng) === slug);
}

export type Judgement = { slug: string; tier: Tier; rank: number; visit_min: number; why_bn: string };

const RawJudgement = z.object({
  id: z.number().int(),
  tier: z.enum(["must", "nice", "extra"]).catch("extra"),
  rank: z.number().catch(999),
  visit_min: z.number().catch(45),
  why_bn: z.string().trim().max(200).catch(""),
});

export function tripPrompt(districtBn: string, places: PlaceRow[]): string {
  const lines = places.map((p, i) => {
    const what = [p.kind_bn, p.era].filter(Boolean).join(", ");
    const about = (p.summary ?? "").replace(/\s+/g, " ").slice(0, 220);
    return `${i + 1}. ${p.label?.trim() || p.name_bn}${what ? ` (${what})` : ""}${about ? `: ${about}` : ""}`;
  });
  return `You are planning a visit to ${districtBn} district, Bangladesh, for "Place & Past", a Bangla map of the history of places. A visitor has come to this district and wants to see what it is known for: its historical places and its famous natural landmarks alike. These are the places on our map in this district (number, name, what it is, summary):

${lines.join("\n")}

For EACH place decide:
- tier: "must" = the few places a first-time visitor must not miss (at least one; at most about a third of the list); "nice" = well worth seeing if there is time; "extra" = only with extra time, or mostly of local interest.
- rank: its importance for a visitor across all places, 1 = the most important (each number once).
- visit_min: how long a typical visit takes, in minutes (15 for a small monument, 60 for a large mosque or museum, 120 or more for a large site, forest or park).
- why_bn: one short, modern Bangla sentence (at most 15 words) telling the visitor why to go.
Use Google Search where it helps to judge how important and how visited a place is. Judge only these places; add none.

Reply with ONLY this JSON, nothing else:
{"places":[{"id":1,"tier":"must","rank":1,"visit_min":60,"why_bn":"..."}]}`;
}

/** Gemini's judgement of the places, checked: every place gets one, at least one is a must. */
export async function judgePlaces(districtBn: string, places: PlaceRow[], ask: (prompt: string) => Promise<string> = (p) => askGemini(p, { timeoutMs: ASK_TIMEOUT_MS })): Promise<Judgement[]> {
  const judged = places.slice(0, MAX_JUDGED);
  const parsed = z.object({ places: z.array(z.unknown()) }).safeParse(extractJson(await ask(tripPrompt(districtBn, judged))));
  if (!parsed.success) throw new Error("Could not read the AI's answer. Try again.");
  const byIndex = new Map<number, z.infer<typeof RawJudgement>>();
  for (const item of parsed.data.places) {
    const j = RawJudgement.safeParse(item);
    if (j.success && j.data.id >= 1 && j.data.id <= judged.length && !byIndex.has(j.data.id)) byIndex.set(j.data.id, j.data);
  }
  if (!byIndex.size) throw new Error("The AI judged none of the places. Try again.");
  const out: Judgement[] = places.map((p, i) => {
    const j = byIndex.get(i + 1);
    return {
      slug: p.slug,
      tier: j?.tier ?? "extra",
      // Unjudged places come after every judged one, in the order they were opened.
      rank: j ? j.rank : 1000 + i,
      visit_min: Math.round(Math.min(480, Math.max(10, j?.visit_min ?? 30))),
      why_bn: j?.why_bn ?? "",
    };
  });
  // Ranks as 1, 2, 3… in the AI's order; and at least one must-see (the most important).
  out.sort((a, b) => a.rank - b.rank).forEach((j, i) => (j.rank = i + 1));
  if (!out.some((j) => j.tier === "must")) out[0].tier = "must";
  return out;
}

/** Which places were judged: a new or removed place makes a new key. */
const placesKey = (places: PlaceRow[]) => createHash("sha1").update(places.map((p) => p.slug).sort().join(",")).digest("hex").slice(0, 20);
const missingTable = (code?: string) => code === "42P01" || code === "PGRST205";

/** The saved judgement of a district (and the key of the places it judged), if any. */
async function saved(district: string): Promise<{ key: string; judgements: Judgement[] } | null> {
  const { data, error } = await db().from("district_trips").select("places_key,judgements").eq("district", district).maybeSingle();
  if (error) {
    if (!missingTable(error.code)) console.error("district_trips:", error.message);
    return null;
  }
  return data ? { key: data.places_key as string, judgements: data.judgements as Judgement[] } : null;
}

async function save(district: string, key: string, judgements: Judgement[]): Promise<void> {
  const { error } = await db().from("district_trips").upsert({ district, places_key: key, judgements, updated_at: new Date().toISOString() });
  // Before the migration: the plan still works, it is only judged again next time.
  if (error && !missingTable(error.code)) console.error("district_trips:", error.message);
}

/** One judgement at a time per district (two visitors arriving together share it). */
const inFlight = new Map<string, Promise<Judgement[]>>();

/**
 * A district's places with their judgement for a visit. Judged by the AI the first time, and again
 * when the district's places change; a failed new judgement falls back to the last one (places
 * added since count as "extra time"). Throws only when there is nothing to show.
 */
export async function tripData(district: string, deps: { ask?: (prompt: string) => Promise<string>; /** false: only what is saved, never a new AI call (page renders, crawlers). */ judge?: boolean } = {}): Promise<TripData> {
  const d = getDistrict(district);
  if (!d) throw new Error("No such district");
  const places = await districtPlaces(district);
  const key = placesKey(places);
  const old = places.length ? await saved(district) : null;
  let judgements = old?.key === key ? old.judgements : null;
  if (!judgements && deps.judge === false) judgements = old?.judgements ?? null;
  if (!judgements && places.length >= 2 && deps.judge !== false) {
    let job = inFlight.get(district);
    if (!job) {
      job = judgePlaces(d.name_bn, places, deps.ask).then(async (j) => {
        await save(district, key, j);
        return j;
      });
      inFlight.set(district, job);
      job.finally(() => inFlight.delete(district)).catch(() => {});
    }
    try {
      judgements = await job;
    } catch (e) {
      if (!old) throw e;
      console.error(`trip ${district}: judging again failed, the last judgement is used:`, (e as Error).message);
      judgements = old.judgements;
    }
  }
  const by = new Map((judgements ?? []).map((j) => [j.slug, j]));
  const list: TripPlace[] = places.map((p, i) => {
    const j = by.get(p.slug);
    const thumb = smallPicture(p.photo);
    return {
      slug: p.slug,
      name: p.name_bn,
      label: p.label?.trim() || p.name_bn,
      lat: p.lat,
      lng: p.lng,
      ...(p.kind ? { kind: p.kind } : {}),
      // One place alone is the must-see; a place added after the judgement waits as "extra time".
      tier: j?.tier ?? (places.length === 1 ? "must" : "extra"),
      rank: j?.rank ?? 1000 + i,
      visit_min: j?.visit_min ?? 30,
      why_bn: j?.why_bn ?? "",
      ...(thumb ? { thumb } : {}),
    };
  });
  return { district, places: list, generated_at: new Date().toISOString() };
}

/** A district's plan as saved, never judged now: null when it has none yet (or too few places). */
export async function savedTripData(district: string): Promise<TripData | null> {
  const data = await tripData(district, { judge: false });
  // Nothing judged: every place would show as "extra time".
  return data.places.length >= 2 && data.places.some((p) => p.tier === "must" && p.rank < 1000) ? data : null;
}

/** Districts that have a saved plan, for the sitemap. */
export async function judgedDistricts(): Promise<string[]> {
  const { data, error } = await db().from("district_trips").select("district");
  if (error) return [];
  return (data ?? []).map((r) => r.district as string);
}
