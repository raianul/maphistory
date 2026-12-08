/**
 * Imports the 1971 event set (the /1971 map) as drafts in Admin → Events, with their sources as AI
 * suggestions (not verified). Upserts by slug:
 *   - a new slug is saved as a draft (ai_assisted, map_kind, extra_pins) with its sources;
 *   - a slug that is still a draft is updated and its AI-suggested sources replaced (an editor's
 *     own sources are kept);
 *   - a slug that has moved on (in review, published, archived) is left alone.
 *
 *   pnpm tsx --env-file=.env.local scripts/import-1971.ts ../1971-map/all-events.json --dry
 *   (without --dry it writes to the database in .env.local)
 */
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { toImportRows } from "../src/lib/map1971-import";

const file = process.argv.slice(2).find((a) => !a.startsWith("-"));
const dry = process.argv.includes("--dry");
if (!file) throw new Error("Give the JSON file, e.g. scripts/import-1971.ts all-events.json --dry");

async function main() {
  const rows = toImportRows(JSON.parse(readFileSync(file!, "utf8")));
  console.log(`${rows.length} events in ${file}${dry ? " (dry run: nothing is saved)" : ""}`);

  const { data: existing, error } = await db()
    .from("historical_events")
    .select("id,slug,status")
    .in("slug", rows.map((r) => r.event.slug));
  if (error) throw new Error(`Database: ${error.message}`);
  const bySlug = new Map((existing ?? []).map((e) => [e.slug as string, e as { id: string; status: string }]));

  let added = 0, updated = 0, skipped = 0;
  for (const { event, sources } of rows) {
    const had = bySlug.get(event.slug);
    const what = `${event.event_day ?? "-"}/${event.event_month ?? "-"} ${event.map_kind?.padEnd(11)} ${event.slug} · ${sources.length} sources${event.extra_pins ? ` · ${event.extra_pins.length} extra pins` : ""}`;
    if (had && had.status !== "draft") {
      skipped++;
      console.log(`  –  skip (${had.status}) ${what}`);
      continue;
    }
    if (dry) {
      if (had) updated++;
      else added++;
      console.log(`  ${had ? "~  update" : "+  add   "} ${what}`);
      continue;
    }
    const { data: saved, error: e1 } = await db().from("historical_events").upsert(event, { onConflict: "slug" }).select("id").single();
    if (e1) throw new Error(`${event.slug}: ${e1.message}`);
    // Replace only the AI-suggested sources; an editor's own stay.
    const { error: e2 } = await db().from("historical_event_sources").delete().eq("event_id", saved.id).eq("origin", "ai_suggestion");
    if (e2) throw new Error(`${event.slug} sources: ${e2.message}`);
    if (sources.length) {
      const { error: e3 } = await db().from("historical_event_sources").insert(sources.map((s) => ({ ...s, event_id: saved.id })));
      if (e3) throw new Error(`${event.slug} sources: ${e3.message}`);
    }
    if (had) updated++;
    else added++;
    console.log(`  ✓  ${had ? "updated" : "added  "} ${what}`);
  }
  console.log(`${dry ? "Would add" : "Added"} ${added}, ${dry ? "would update" : "updated"} ${updated}, skipped ${skipped}.`);
}
main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
