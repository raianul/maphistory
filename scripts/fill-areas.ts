/**
 * Gives every saved place its district and division (stories.district / stories.division), now:
 *   pnpm fill-areas            places that have none yet
 *   pnpm fill-areas --all      every place again (e.g. after the shapes change), only changed rows written
 * Run the story_areas migration in Supabase first. The app does the first case on its own too
 * (place-area.ts), this is for doing it at once and seeing the result.
 */
import { createClient } from "@supabase/supabase-js";
import { getDistrict } from "../src/lib/bd-areas";
import { areaColumns } from "../src/lib/bd-area-shapes";

const all = process.argv.includes("--all");
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY: in .env.local (vercel env pull .env.local), or before the command.");
  process.exit(1);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

type Row = { id: string; name_bn: string; lat: number; lng: number; district: string | null; division: string | null };
const PAGE = 1000;
const IDS_PER_UPDATE = 150;

async function main() {
  const rows: Row[] = [];
  for (let page = 0; ; page++) {
    let q = db.from("stories").select("id,name_bn,lat,lng,district,division").order("id").range(page * PAGE, page * PAGE + PAGE - 1);
    if (!all) q = q.is("district", null);
    const { data, error } = await q;
    if (error) {
      if (error.code === "42703" || error.code === "PGRST204") throw new Error("No district column yet: run supabase/migrations/20261129010000_story_areas.sql in Supabase first.");
      throw new Error(error.message);
    }
    rows.push(...(data as Row[]));
    if (data.length < PAGE) break;
  }

  const groups = new Map<string, { cols: { district: string; division: string }; ids: string[] }>();
  const outside: string[] = [];
  for (const r of rows) {
    const cols = areaColumns(r.lat, r.lng);
    if (r.district === cols.district && r.division === cols.division) continue;
    if (!cols.district) outside.push(`${r.name_bn} (${r.lat}, ${r.lng})`);
    const g = groups.get(cols.district) ?? { cols, ids: [] };
    g.ids.push(r.id);
    groups.set(cols.district, g);
  }

  let written = 0;
  for (const { cols, ids } of groups.values()) {
    for (let i = 0; i < ids.length; i += IDS_PER_UPDATE) {
      const { error } = await db.from("stories").update(cols).in("id", ids.slice(i, i + IDS_PER_UPDATE));
      if (error) throw new Error(error.message);
    }
    written += ids.length;
  }

  console.log(`${rows.length} place(s) checked, ${written} updated.`);
  const list = [...groups.values()].filter((g) => g.cols.district).sort((a, b) => b.ids.length - a.ids.length);
  for (const g of list) console.log(`  ${String(g.ids.length).padStart(4)}  ${getDistrict(g.cols.district)!.name_en} (${g.cols.division})`);
  if (outside.length) {
    console.log(`  ${String(outside.length).padStart(4)}  outside Bangladesh (or off the coast):`);
    for (const o of outside.slice(0, 20)) console.log(`          ${o}`);
    if (outside.length > 20) console.log(`          … and ${outside.length - 20} more`);
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
