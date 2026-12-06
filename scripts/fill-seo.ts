/**
 * Saves the hand-written search titles and descriptions in content/seo-overrides.json to Supabase:
 *   pnpm fill-seo            save them all (a changed row is updated, others are left alone)
 *   pnpm fill-seo --dry      only show what would change
 * Run supabase/migrations/20261206000000_seo_overrides.sql in Supabase first.
 * Pages pick the change up within an hour (their cache), or on the next deploy.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { db } from "../src/lib/db";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY: in .env.local (vercel env pull .env.local), or before the command.");
  process.exit(1);
}

type Row = { path: string; title: string; description: string };
const TAIL = " | Place & Past";

async function main() {
  const dry = process.argv.includes("--dry");
  const rows: Row[] = JSON.parse(readFileSync(join(process.cwd(), "content/seo-overrides.json"), "utf8"));
  const { data: saved, error } = await db().from("seo_overrides").select("path,title,description");
  if (error) throw new Error(`seo_overrides: ${error.message} (run the migration first?)`);
  const before = new Map((saved ?? []).map((r) => [r.path as string, r as Row]));
  const n = { added: 0, changed: 0, same: 0 };
  for (const r of rows) {
    if (!/^\/(place|division|district)\/[a-z0-9-]+$/.test(r.path)) throw new Error(`Bad path: ${r.path}`);
    const long = (r.title + TAIL).length > 65 ? `  (title ${r.title.length + TAIL.length} chars, may be cut)` : "";
    const old = before.get(r.path);
    if (old && old.title === r.title && old.description === r.description) {
      n.same++;
      console.log(`  =  ${r.path}`);
      continue;
    }
    old ? n.changed++ : n.added++;
    console.log(`  ${old ? "~" : "+"}  ${r.path}: ${r.title}${long}`);
  }
  if (!dry && n.added + n.changed) {
    const { error: e } = await db().from("seo_overrides").upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })));
    if (e) throw new Error(`seo_overrides: ${e.message}`);
  }
  console.log(`\n${n.added} added, ${n.changed} changed, ${n.same} unchanged${dry ? " (dry run, nothing saved)" : ""}.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
