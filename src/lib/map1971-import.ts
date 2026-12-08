/**
 * The 1971 event set (~/Personal/placeandpast/1971-map/all-events.json) as database rows: each
 * event a draft in historical_events, its sources AI suggestions (never verified). Used by
 * scripts/import-1971.ts and, on a developer's computer only, the /1971 page's preview of the file.
 * No database here: tested in tests/map1971.test.ts.
 */
import { z } from "zod";
import { EventFields, ExtraPin, MAP_KINDS, SOURCE_TYPES, type EventFieldsT, type SourceFieldsT } from "./events/schema";

/** One event in the file. `pin` (how sure the marker is) is for the reviewer only and is not saved. */
export const FileEvent = z.object({
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable().optional(),
  narrative: z.string().nullable().optional(),
  event_year: z.number().int(),
  event_month: z.number().int().nullable().optional(),
  event_day: z.number().int().nullable().optional(),
  date_precision: z.enum(["day", "month", "year", "approximate"]),
  date_label: z.string().nullable().optional(),
  recurring: z.boolean().optional(),
  place_name: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  map_kind: z.enum(MAP_KINDS),
  extra_pins: z.array(ExtraPin).nullable().optional(),
  date_note: z.string().nullable().optional(),
  pin: z.string().nullable().optional(),
  sources: z
    .array(
      z.object({
        title: z.string(),
        url: z.string().nullable().optional(),
        author_or_publisher: z.string().nullable().optional(),
        source_type: z.enum(SOURCE_TYPES).optional(),
      }),
    )
    .default([]),
});
export type FileEventT = z.infer<typeof FileEvent>;

export type ImportRow = {
  event: EventFieldsT & { status: "draft"; ai_assisted: true };
  sources: (SourceFieldsT & { origin: "ai_suggestion"; verified: false; position: number })[];
};

/**
 * One file event as its rows: checked with the admin's own rules (EventFields), so a bad entry
 * fails here with the editor's message instead of in the database. The file's date_note (source
 * conflicts to confirm) goes into the first source's notes; `pin` is dropped.
 */
export function toImportRow(raw: unknown): ImportRow {
  const e = FileEvent.parse(raw);
  const fields = EventFields.parse({
    slug: e.slug,
    title: e.title,
    summary: e.summary ?? null,
    narrative: e.narrative ?? null,
    language: "bn",
    event_year: e.event_year,
    event_month: e.event_month ?? null,
    event_day: e.event_day ?? null,
    date_precision: e.date_precision,
    date_label: e.date_label ?? null,
    recurring: e.recurring ?? false,
    place_name: e.place_name ?? null,
    city: e.city ?? null,
    country: e.country ?? "BD",
    lat: e.lat ?? null,
    lng: e.lng ?? null,
    kind: "event",
    map_kind: e.map_kind,
    extra_pins: e.extra_pins?.length ? e.extra_pins : null,
  });
  const note = e.date_note?.trim() || null;
  const sources = e.sources.map((s, i) => ({
    title: s.title,
    url: s.url ?? null,
    author_or_publisher: s.author_or_publisher ?? null,
    source_type: s.source_type ?? "other",
    notes: i === 0 ? note : null,
    origin: "ai_suggestion" as const,
    verified: false as const,
    position: i,
  }));
  return { event: { ...fields, status: "draft", ai_assisted: true }, sources: sources as ImportRow["sources"] };
}

/** Every event in a file (an array), failing on the first bad one with its slug. */
export function toImportRows(file: unknown): ImportRow[] {
  if (!Array.isArray(file)) throw new Error("The file must be a JSON array of events.");
  const slugs = new Set<string>();
  return file.map((raw, i) => {
    const slug = (raw as { slug?: string })?.slug ?? `#${i + 1}`;
    if (slugs.has(slug)) throw new Error(`${slug}: the slug appears twice`);
    slugs.add(slug);
    try {
      return toImportRow(raw);
    } catch (e) {
      const msg = e instanceof z.ZodError ? e.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ") : (e as Error).message;
      throw new Error(`${slug}: ${msg}`);
    }
  });
}
